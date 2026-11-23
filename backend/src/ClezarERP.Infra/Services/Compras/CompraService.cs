using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Compras.Registros;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Compras;
using ClezarERP.Domain.Financeiro;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Compras;

/// <summary>
/// Registra e cancela compras. A compra e as contas a pagar dela saem na mesma transação (o número CMP também): se o financeiro recusa
/// (fornecedor, condição ou categoria que não valem), nada é gravado. Não há edição: cancela e refaz. O cancelamento só acontece se
/// nenhuma parcela tiver baixa.
/// </summary>
public sealed class CompraService(ClezarDbContext db, INumeracao numeracao, IContaPagarService contasAPagar, TimeProvider relogio) : ICompraService
{
    /// <summary>A origem gravada nas contas a pagar que a compra gera.</summary>
    public const string Origem = "Compra";

    private static readonly MapaDeListagem<Compra> Mapa = new MapaDeListagem<Compra>(c => c.Id)
        .Busca(c => c.Fornecedor.Nome, c => c.DocumentoDoFornecedor)
        .Ordenavel("data", c => c.Data, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("numero", c => c.Numero)
        .Ordenavel("fornecedor", c => c.Fornecedor.Nome)
        .Ordenavel("total", c => c.Total)
        .Ordenavel("status", c => c.Status)
        .FiltroIgual("status", c => c.Status, texto => (Enum.TryParse<StatusDaCompra>(texto, true, out var status), status))
        .FiltroIgual("fornecedorId", c => c.FornecedorId, texto => (Guid.TryParse(texto, out var id), id))
        .Filtro("data", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("data", texto);
            return c => (de == null || c.Data >= de) && (ate == null || c.Data <= ate);
        });

    public async Task<PaginaDeResultado<CompraResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await ComBuscaPorNumeroAsync(parametros, ct);
        var pagina = await origem.ListarAsync(
            Mapa,
            ajustados,
            c => new CompraResumoDto(c.Id, c.Numero, "", c.Data, c.FornecedorId, c.Fornecedor.Nome, c.DocumentoDoFornecedor, c.Total, c.Status),
            ct);

        // A referência (CMP-000001) é só apresentação: monta-se depois da consulta, como nas contas.
        return new PaginaDeResultado<CompraResumoDto>([.. pagina.Itens.Select(c => c with { Referencia = Referenciar(c.Numero) })], pagina.Total);
    }

    public async Task<TotaisDeComprasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await ComBuscaPorNumeroAsync(parametros, ct);
        var filtradas = origem.Filtrar(Mapa, ajustados);

        // Uma consulta por total: cada uma é uma soma simples no banco.
        var registradas = filtradas.Where(c => c.Status == StatusDaCompra.Registrada);
        var canceladas = filtradas.Where(c => c.Status == StatusDaCompra.Cancelada);
        return new TotaisDeComprasDto(
            await registradas.SumAsync(c => (decimal?)c.Total, ct) ?? 0m,
            await registradas.CountAsync(ct),
            await canceladas.SumAsync(c => (decimal?)c.Total, ct) ?? 0m,
            await canceladas.CountAsync(ct));
    }

    /// <summary>
    /// A busca que é um número de compra ("CMP-000001", "cmp-1" ou "1") e existe como compra vira filtro por esse número, em vez de busca por
    /// texto. Se não existe compra com o número, a busca segue normal (por exemplo, "123" acha a nota 123 do fornecedor).
    /// </summary>
    private async Task<(IQueryable<Compra> Origem, ParametrosDeListagem Parametros)> ComBuscaPorNumeroAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var origem = db.Compras.AsNoTracking();
        if (Referencia.TentarInterpretar(parametros.Busca, TipoDeNumeracao.Compra.PrefixoPadrao(), out var numero) && await origem.AnyAsync(c => c.Numero == numero, ct))
        {
            return (origem.Where(c => c.Numero == numero), parametros with { Busca = null });
        }

        return (origem, parametros);
    }

    public async Task<ResultadoDeCompra<CompraDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var compra = await db.Compras.AsNoTracking()
            .Include(c => c.Fornecedor)
            .Include(c => c.CondicaoDePagamento)
            .Include(c => c.CategoriaFinanceira)
            .Include(c => c.Itens)
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Id == id, ct);
        if (compra is null)
        {
            return ResultadoDeCompra.NaoEncontrado<CompraDto>();
        }

        var prefixoDaParcela = TipoDeNumeracao.ContaPagar.PrefixoPadrao();
        var parcelas = await db.ContasAPagar.AsNoTracking()
            .Where(t => t.OrigemTipo == Origem && t.OrigemId == id)
            .OrderBy(t => t.Parcela)
            .ToListAsync(ct);

        return ResultadoDeCompra.Ok(new CompraDto(
            compra.Id,
            compra.Numero,
            Referenciar(compra.Numero),
            compra.Data,
            compra.FornecedorId,
            compra.Fornecedor.Nome,
            compra.DocumentoDoFornecedor,
            compra.CondicaoDePagamentoId,
            compra.CondicaoDePagamento.Nome,
            compra.CategoriaFinanceiraId,
            compra.CategoriaFinanceira.Nome,
            compra.Subtotal,
            compra.Desconto,
            compra.Frete,
            compra.Total,
            compra.Observacao,
            compra.Status,
            compra.CanceladaEm,
            compra.MotivoDoCancelamento,
            [.. compra.Itens.OrderBy(i => i.Ordem).Select(i => new ItemDeCompraDto(i.Id, i.Ordem, i.Descricao, i.Unidade, i.Quantidade, i.ValorUnitario, i.Total))],
            [.. parcelas.Select(t => new ParcelaDaCompraDto(t.Id, Referencia.Formatar(prefixoDaParcela, t.Numero), t.Parcela, t.Vencimento, t.Valor, t.Saldo, t.Status))]));
    }

    public async Task<ResultadoDeCompra<CompraDto>> RegistrarAsync(CompraRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidacaoDeCompra.Validar(dados) is { } invalida)
        {
            return ResultadoDeCompra.Invalido<CompraDto>(invalida.Campo, invalida.Mensagem);
        }

        var compra = Montar(dados);

        // Sem Commit, sair daqui desfaz tudo: o número, a compra e as parcelas.
        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        compra.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Compra, ct);

        // O financeiro confere fornecedor, condição e categoria antes de gravar; o id da compra já existe e serve de origem.
        var descricao = Texto.Limitar(string.IsNullOrWhiteSpace(compra.DocumentoDoFornecedor) ? $"Compra {Referenciar(compra.Numero)}" : $"Compra {Referenciar(compra.Numero)} · {compra.DocumentoDoFornecedor}", 200);
        var titulos = await contasAPagar.CriarDeOrigemAsync(
            new ContaPagarRequest(compra.FornecedorId, descricao, compra.Total, null, compra.Data, null, compra.CondicaoDePagamentoId, compra.CategoriaFinanceiraId, compra.Observacao),
            Origem,
            compra.Id,
            ct);
        if (!titulos.Sucesso)
        {
            return titulos.Falha == FalhaDeTitulo.Invalido
                ? ResultadoDeCompra.Invalido<CompraDto>(titulos.Campo!, titulos.Mensagem!)
                : ResultadoDeCompra.NaoPermitido<CompraDto>(titulos.Mensagem ?? "As contas a pagar da compra não puderam ser geradas.");
        }

        if (dados.PagarAgora is { } pagamento && await PagarNaHoraAsync(compra, titulos.Valor!, pagamento, ct) is { } recusa)
        {
            return recusa;
        }

        db.Compras.Add(compra);
        await db.SaveChangesAsync(ct);
        await transacao.CommitAsync(ct);
        db.ChangeTracker.Clear();

        return await ObterAsync(compra.Id, ct);
    }

    public async Task<ResultadoDeCompra<CompraDto>> CancelarAsync(Guid id, CancelamentoDeCompraRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return ResultadoDeCompra.Invalido<CompraDto>("motivo", "Explique o motivo do cancelamento.");
        }

        var existente = await db.Compras.AsNoTracking().Where(c => c.Id == id).Select(c => new { c.Status }).FirstOrDefaultAsync(ct);
        if (existente is null)
        {
            return ResultadoDeCompra.NaoEncontrado<CompraDto>();
        }

        if (existente.Status == StatusDaCompra.Cancelada)
        {
            return ResultadoDeCompra.NaoPermitido<CompraDto>("A compra já está cancelada.");
        }

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        var parcelas = await contasAPagar.CancelarDeOrigemAsync(Origem, id, ct);
        if (!parcelas.Sucesso)
        {
            return parcelas.Falha == FalhaDeTitulo.Conflito
                ? ResultadoDeCompra.Conflito<CompraDto>()
                : ResultadoDeCompra.NaoPermitido<CompraDto>(parcelas.Mensagem ?? "As parcelas da compra não puderam ser canceladas.");
        }

        try
        {
            var compra = await db.Compras.FirstAsync(c => c.Id == id, ct);
            compra.Cancelar(dados.Data ?? RelogioDoBrasil.Hoje(relogio), Texto.Limitar(motivo, 300));
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeCompra.Conflito<CompraDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    /// <summary>Baixa na hora a parcela única da compra à vista. Devolve a recusa (a compra inteira é desfeita) ou nada, se pagou.</summary>
    private async Task<ResultadoDeCompra<CompraDto>?> PagarNaHoraAsync(Compra compra, IReadOnlyList<ContaPagarDto> parcelas, PagamentoNaHoraRequest pagamento, CancellationToken ct)
    {
        // À vista vence na data da compra; se ela cai no fim de semana, o vencimento vai para o próximo dia útil (regra dos títulos).
        if (parcelas is not [{ } unica] || unica.Vencimento != DiasUteis.ProximoUtil(compra.Data))
        {
            return ResultadoDeCompra.Invalido<CompraDto>("pagarAgora", "Só a compra à vista (uma parcela, vencendo na data da compra) pode ser paga na hora.");
        }

        var baixa = await contasAPagar.BaixarAsync(
            unica.Id,
            new BaixaRequest(compra.Data, unica.Valor, 0m, 0m, 0m, null, pagamento.ContaBancariaId, pagamento.MeioDePagamentoId, null),
            ct);
        if (baixa.Sucesso)
        {
            return null;
        }

        return baixa.Falha == FalhaDeTitulo.Invalido
            ? ResultadoDeCompra.Invalido<CompraDto>(baixa.Campo is "contaBancariaId" or "meioDePagamentoId" ? baixa.Campo : "pagarAgora", baixa.Mensagem!)
            : ResultadoDeCompra.NaoPermitido<CompraDto>(baixa.Mensagem ?? "A compra não pôde ser paga na hora.");
    }

    private static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Compra.PrefixoPadrao(), numero);

    private static Compra Montar(CompraRequest dados)
    {
        var compra = new Compra
        {
            FornecedorId = dados.FornecedorId,
            Data = dados.Data,
            DocumentoDoFornecedor = string.IsNullOrWhiteSpace(dados.DocumentoDoFornecedor) ? null : dados.DocumentoDoFornecedor.Trim(),
            CondicaoDePagamentoId = dados.CondicaoDePagamentoId,
            CategoriaFinanceiraId = dados.CategoriaFinanceiraId,
            Desconto = dados.Desconto,
            Frete = dados.Frete,
            Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim(),
        };

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            var novo = new ItemDeCompra
            {
                CompraId = compra.Id,
                Ordem = i + 1,
                Descricao = item.Descricao.Trim(),
                Unidade = string.IsNullOrWhiteSpace(item.Unidade) ? "un" : item.Unidade.Trim(),
                Quantidade = item.Quantidade,
                ValorUnitario = item.ValorUnitario,
            };
            novo.CalcularTotal();
            compra.Itens.Add(novo);
        }

        compra.CalcularTotal();
        return compra;
    }
}
