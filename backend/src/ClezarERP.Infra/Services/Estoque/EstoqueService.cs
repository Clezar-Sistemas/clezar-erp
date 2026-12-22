using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Comum;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Saldo e movimentações. O saldo só muda por <see cref="MovimentarAsync"/>, que lança tudo de uma vez ou nada. Duas
/// movimentações simultâneas no mesmo SKU não se atropelam: a segunda a gravar é recusada (conflito) e a pessoa tenta de novo.
/// </summary>
public sealed class EstoqueService(ClezarDbContext db, IProdutoService produtos, IArmazenamentoDeImagens armazenamento, IReservasDeEstoque reservas) : IEstoqueService
{
    private static readonly MapaDeListagem<Produto> MapaDeSaldos = new MapaDeListagem<Produto>(p => p.Id)
        .Busca(p => p.Referencia, p => p.Nome)
        .Ordenavel("referencia", p => p.Referencia, padrao: true)
        .Ordenavel("produto", p => p.Nome)
        .Ordenavel("marca", p => p.Marca.Nome)
        .Ordenavel("quantidade", p => p.Skus.Sum(s => s.Saldo == null ? 0 : s.Saldo.Quantidade))
        .FiltroTexto("referencia", p => p.Referencia)
        .FiltroTexto("produto", p => p.Nome)
        .FiltroIgual("produtoId", p => p.Id, Identificador)
        .FiltroIgual("grade", p => p.GradeId, Identificador)
        // Produtos que têm o tamanho (igual, sem diferenciar maiúscula: "4" não traz o "14").
        .Filtro("tamanho", texto =>
        {
            var tamanho = texto.Trim().ToLowerInvariant();
#pragma warning disable CA1862 // vira lower(...) no SQL; StringComparison não é traduzido pelo EF
            return p => p.Skus.Any(s => s.Tamanho.Nome.ToLower() == tamanho);
#pragma warning restore CA1862
        })
        .FiltroIgual("marcaId", p => p.MarcaId, Identificador)
        .FiltroIgual("colecaoId", p => p.ColecaoId, texto => (Guid.TryParse(texto, out var id), (Guid?)id));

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
        var arvore = new ArvoreDeCategorias<Categoria>(await db.Categorias.AsNoTracking().ToListAsync(ct));
        var (consulta, parametrosSemCategoria) = FiltroPorCategoria.Aplicar(db.Produtos.AsNoTracking(), parametros, arvore);
        var pagina = await consulta.ListarAsync(
            MapaDeSaldos,
            parametrosSemCategoria,
            p => new LinhaDeSaldo(
                p.Id,
                p.Referencia,
                p.Nome,
                p.Marca.Nome,
                p.Grade.Nome,
                p.CategoriaId,
                p.Imagens.OrderBy(i => i.Ordem).Select(i => i.Chave).FirstOrDefault(),
                p.Skus.Sum(s => s.Saldo == null ? 0 : s.Saldo.Quantidade),
                p.Ativo,
                p.Skus.OrderBy(s => s.Tamanho.Ordem).Select(s => new SaldoDoTamanhoDto(s.Id, s.Tamanho.Nome, s.Saldo == null ? 0 : s.Saldo.Quantidade, 0)).ToList()),
            ct);

        var separadas = await reservas.PorSkuAsync([.. pagina.Itens.SelectMany(l => l.Tamanhos).Select(t => t.SkuId)], ct);
        return new PaginaDeResultado<SaldoResumoDto>(
            [.. pagina.Itens.Select(l => new SaldoResumoDto(l.ProdutoId, l.Referencia, l.Produto, l.Marca, l.Grade, l.CategoriaId is { } categoria ? arvore.Caminho(categoria) : null, l.ImagemChave is null ? null : armazenamento.UrlDe(l.ImagemChave), l.Total, l.Ativo, [.. l.Tamanhos.Select(t => t with { Reservado = separadas.GetValueOrDefault(t.SkuId) })]))],
            pagina.Total);
    }

    private sealed record LinhaDeSaldo(Guid ProdutoId, string Referencia, string Produto, string Marca, string Grade, Guid? CategoriaId, string? ImagemChave, int Total, bool Ativo, List<SaldoDoTamanhoDto> Tamanhos);

    public async Task<PaginaDeResultado<MovimentacaoResumoDto>> ListarMovimentacoesAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await MovimentacoesDaVenda.AplicarAsync(db, db.Movimentacoes.AsNoTracking(), parametros, ct);
        return await origem.ListarAsync(
            MapaDeMovimentacoes,
            ajustados,
            m => new MovimentacaoResumoDto(m.Id, m.CriadoEm, m.Sku.ProdutoId, m.Sku.Produto.Referencia, m.Sku.Produto.Nome, m.Sku.Tamanho.Nome, m.Tipo, m.Quantidade, m.SaldoApos, m.Observacao),
            ct);
    }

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
