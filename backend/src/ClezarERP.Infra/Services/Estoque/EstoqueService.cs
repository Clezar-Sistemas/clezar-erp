using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Saldo e movimentações. O saldo só muda por <see cref="MovimentarAsync"/>, que lança tudo de uma vez ou nada. Duas
/// movimentações simultâneas no mesmo SKU não se atropelam: a segunda a gravar é recusada (conflito) e a pessoa tenta de novo.
/// </summary>
public sealed class EstoqueService(ClezarDbContext db, IProdutoService produtos) : IEstoqueService
{
    private static readonly MapaDeListagem<Sku> MapaDeSaldos = new MapaDeListagem<Sku>(s => s.Id)
        .Busca(s => s.Produto.Referencia, s => s.Produto.Nome)
        .Ordenavel("referencia", s => s.Produto.Referencia, padrao: true)
        .Ordenavel("produto", s => s.Produto.Nome)
        .Ordenavel("marca", s => s.Produto.Marca.Nome)
        .Ordenavel("tamanho", s => s.Tamanho.Ordem)
        .Ordenavel("quantidade", s => s.Saldo == null ? 0 : s.Saldo.Quantidade)
        .FiltroTexto("referencia", s => s.Produto.Referencia)
        .FiltroTexto("produto", s => s.Produto.Nome)
        .FiltroTexto("tamanho", s => s.Tamanho.Nome)
        .FiltroIgual("produtoId", s => s.ProdutoId, Identificador)
        .FiltroIgual("marcaId", s => s.Produto.MarcaId, Identificador);

    private static readonly MapaDeListagem<MovimentacaoEstoque> MapaDeMovimentacoes = new MapaDeListagem<MovimentacaoEstoque>(m => m.Id)
        .Busca(m => m.Sku.Produto.Referencia, m => m.Sku.Produto.Nome, m => m.Observacao)
        .Ordenavel("data", m => m.CriadoEm, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("referencia", m => m.Sku.Produto.Referencia)
        .Ordenavel("tipo", m => m.Tipo)
        .Ordenavel("quantidade", m => m.Quantidade)
        .FiltroTexto("referencia", m => m.Sku.Produto.Referencia)
        .FiltroTexto("produto", m => m.Sku.Produto.Nome)
        .FiltroIgual("produtoId", m => m.Sku.ProdutoId, Identificador)
        .FiltroIgual("tipo", m => m.Tipo, TipoDaMovimentacao);

    private static (bool Ok, Guid Valor) Identificador(string texto) => (Guid.TryParse(texto, out var id), id);

    private static (bool Ok, TipoDeMovimentacao Valor) TipoDaMovimentacao(string texto) => (Enum.TryParse<TipoDeMovimentacao>(texto, true, out var tipo), tipo);

    public async Task<PaginaDeResultado<SaldoResumoDto>> ListarSaldosAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(parametros);
        // Sem ordem pedida: por referência e, dentro dela, na ordem dos tamanhos da grade.
        if (string.IsNullOrWhiteSpace(parametros.Ordenar))
        {
            parametros = parametros with { Ordenar = "referencia,tamanho" };
        }

        return await db.Skus.AsNoTracking().ListarAsync(
            MapaDeSaldos,
            parametros,
            s => new SaldoResumoDto(s.Id, s.ProdutoId, s.Produto.Referencia, s.Produto.Nome, s.Produto.Marca.Nome, s.Tamanho.Nome, s.Saldo == null ? 0 : s.Saldo.Quantidade, s.Produto.Ativo),
            ct);
    }

    public Task<PaginaDeResultado<MovimentacaoResumoDto>> ListarMovimentacoesAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Movimentacoes.AsNoTracking().ListarAsync(
            MapaDeMovimentacoes,
            parametros,
            m => new MovimentacaoResumoDto(m.Id, m.CriadoEm, m.Sku.ProdutoId, m.Sku.Produto.Referencia, m.Sku.Produto.Nome, m.Sku.Tamanho.Nome, m.Tipo, m.Quantidade, m.SaldoApos, m.Observacao),
            ct);

    public async Task<ResultadoDeMovimentacao> MovimentarAsync(MovimentarRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (!await db.Produtos.AnyAsync(p => p.Id == dados.ProdutoId, ct))
        {
            return ResultadoDeMovimentacao.Erro(FalhaDeMovimentacao.ProdutoNaoEncontrado);
        }

        var ids = dados.Itens.Select(i => i.SkuId).ToList();
        var skus = await db.Skus.Include(s => s.Tamanho).Include(s => s.Saldo).Where(s => s.ProdutoId == dados.ProdutoId && ids.Contains(s.Id)).ToListAsync(ct);
        if (skus.Count != ids.Distinct().Count())
        {
            return ResultadoDeMovimentacao.Erro(FalhaDeMovimentacao.SkuInvalido);
        }

        foreach (var item in dados.Itens)
        {
            var sku = skus.Single(s => s.Id == item.SkuId);
            var variacao = dados.Tipo == TipoDeMovimentacao.Saida ? -item.Quantidade : item.Quantidade;

            // O saldo nunca fica negativo: uma saída (ou ajuste para menos) maior que o que há é recusada.
            if ((sku.Saldo?.Quantidade ?? 0) + variacao < 0)
            {
                return ResultadoDeMovimentacao.Erro(FalhaDeMovimentacao.SaldoInsuficiente, sku.Tamanho.Nome);
            }

            sku.Saldo = RegistroDeMovimento.Aplicar(db, sku.Saldo, sku.Id, dados.Tipo, variacao, dados.Observacao);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Outra movimentação gravou o mesmo SKU no meio: nada foi aplicado.
            return ResultadoDeMovimentacao.Erro(FalhaDeMovimentacao.Conflito);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas primeiras movimentações do mesmo SKU ao mesmo tempo: o índice único do saldo decide.
            return ResultadoDeMovimentacao.Erro(FalhaDeMovimentacao.Conflito);
        }

        db.ChangeTracker.Clear();
        var produto = await produtos.ObterAsync(dados.ProdutoId, ct);
        return ResultadoDeMovimentacao.Ok(produto.Valor!);
    }
}
