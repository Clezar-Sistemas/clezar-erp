using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Compras;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Compras.Registros;

/// <summary>Uma linha da compra, em texto livre. Quantidade com até 3 casas e valor unitário com até 4.</summary>
public sealed record ItemDeCompraRequest(string Descricao, string? Unidade, decimal Quantidade, decimal ValorUnitario);

/// <summary>Pagar na hora: a conta (e o meio, se quiser) de onde sai o dinheiro. Só vale para compra à vista (uma parcela, vencendo na data da compra).</summary>
public sealed record PagamentoNaHoraRequest(Guid ContaBancariaId, Guid? MeioDePagamentoId);

/// <summary>
/// Registra uma compra. As parcelas e os vencimentos saem da condição de pagamento, a partir da <c>Data</c>; o total é a soma dos itens
/// menos o <c>Desconto</c> mais o <c>Frete</c>. A categoria é de despesa. Com <c>PagarAgora</c>, a compra à vista já nasce paga: a baixa sai
/// na mesma transação, na data da compra.
/// </summary>
public sealed record CompraRequest(
    Guid FornecedorId,
    DateOnly Data,
    string? DocumentoDoFornecedor,
    IReadOnlyList<ItemDeCompraRequest> Itens,
    decimal Desconto,
    decimal Frete,
    Guid CondicaoDePagamentoId,
    Guid CategoriaFinanceiraId,
    string? Observacao,
    PagamentoNaHoraRequest? PagarAgora = null);

/// <summary>Cancela a compra e as parcelas que ela gerou. O motivo é obrigatório; sem data, vale hoje.</summary>
public sealed record CancelamentoDeCompraRequest(string Motivo, DateOnly? Data);

public sealed record CompraResumoDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly Data,
    Guid FornecedorId,
    string Fornecedor,
    string? DocumentoDoFornecedor,
    decimal Total,
    StatusDaCompra Status);

public sealed record ItemDeCompraDto(Guid Id, int Ordem, string Descricao, string Unidade, decimal Quantidade, decimal ValorUnitario, decimal Total);

/// <summary>Uma parcela (conta a pagar) que a compra gerou.</summary>
public sealed record ParcelaDaCompraDto(Guid Id, string Referencia, int Parcela, DateOnly Vencimento, decimal Valor, decimal Saldo, StatusDoTitulo Status);

public sealed record CompraDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly Data,
    Guid FornecedorId,
    string Fornecedor,
    string? DocumentoDoFornecedor,
    Guid CondicaoDePagamentoId,
    string CondicaoDePagamento,
    Guid CategoriaFinanceiraId,
    string Categoria,
    decimal Subtotal,
    decimal Desconto,
    decimal Frete,
    decimal Total,
    string? Observacao,
    StatusDaCompra Status,
    DateOnly? CanceladaEm,
    string? MotivoDoCancelamento,
    IReadOnlyList<ItemDeCompraDto> Itens,
    IReadOnlyList<ParcelaDaCompraDto> Parcelas);

/// <summary>Os totais do que a lista mostra: o que foi comprado (registradas) e o que foi cancelado, com a quantidade de cada um.</summary>
public sealed record TotaisDeComprasDto(decimal Comprado, int Registradas, decimal Cancelado, int Canceladas);

public enum FalhaDeCompra
{
    NaoEncontrado,

    /// <summary>Dado que não vale (item sem quantidade, fornecedor inexistente...): <c>Campo</c> e <c>Mensagem</c> dizem qual.</summary>
    Invalido,

    /// <summary>A regra de negócio recusa (compra já cancelada, parcela com baixa...).</summary>
    NaoPermitido,

    /// <summary>Outra pessoa mexeu na mesma compra no meio: nada foi gravado.</summary>
    Conflito,
}

public sealed record ResultadoDeCompra<T>(T? Valor, FalhaDeCompra? Falha, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeCompra
{
    public static ResultadoDeCompra<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeCompra<T> NaoEncontrado<T>() => new(default, FalhaDeCompra.NaoEncontrado);

    public static ResultadoDeCompra<T> Invalido<T>(string campo, string mensagem) => new(default, FalhaDeCompra.Invalido, campo, mensagem);

    public static ResultadoDeCompra<T> NaoPermitido<T>(string mensagem) => new(default, FalhaDeCompra.NaoPermitido, null, mensagem);

    public static ResultadoDeCompra<T> Conflito<T>() => new(default, FalhaDeCompra.Conflito);
}

public interface ICompraService
{
    /// <summary>
    /// Busca por fornecedor e documento, ou pelo número da compra (<c>CMP-000001</c> ou só <c>1</c>, se existir uma compra com ele). Filtros: <c>status</c>, <c>fornecedorId</c> e <c>data</c> (<c>aaaa-mm-dd..aaaa-mm-dd</c>). Ordem padrão: data, da mais nova.</summary>
    Task<PaginaDeResultado<CompraResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Os totais do que a lista mostra, com a mesma busca e os mesmos filtros dela.</summary>
    Task<TotaisDeComprasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeCompra<CompraDto>> ObterAsync(Guid id, CancellationToken ct);

    /// <summary>Registra a compra e gera as contas a pagar, na mesma transação: ou saem as duas coisas ou nenhuma.</summary>
    Task<ResultadoDeCompra<CompraDto>> RegistrarAsync(CompraRequest dados, CancellationToken ct);

    /// <summary>Cancela a compra e as parcelas dela. Só vale se nenhuma parcela tiver baixa.</summary>
    Task<ResultadoDeCompra<CompraDto>> CancelarAsync(Guid id, CancelamentoDeCompraRequest dados, CancellationToken ct);
}
