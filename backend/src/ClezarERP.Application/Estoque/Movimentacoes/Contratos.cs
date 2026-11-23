using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;

namespace ClezarERP.Application.Estoque.Movimentacoes;

/// <summary>Saldo de um tamanho (SKU) do produto.</summary>
public sealed record SaldoDoTamanhoDto(Guid SkuId, string Tamanho, int Quantidade);

/// <summary>Linha do saldo: um produto, com a foto principal, o total de peças e o saldo de cada tamanho (na ordem da grade).</summary>
public sealed record SaldoResumoDto(Guid ProdutoId, string Referencia, string Produto, string Marca, string Grade, string? Categoria, string? ImagemUrl, int Total, bool Ativo, IReadOnlyList<SaldoDoTamanhoDto> Tamanhos);

/// <summary>Linha do histórico. <c>Quantidade</c> é a variação, com sinal.</summary>
public sealed record MovimentacaoResumoDto(
    Guid Id,
    DateTime Data,
    Guid ProdutoId,
    string Referencia,
    string Produto,
    string Tamanho,
    TipoDeMovimentacao Tipo,
    int Quantidade,
    int SaldoApos,
    string? Observacao);

/// <summary>
/// Quantidade de um SKU. Em Entrada e Saída é positiva (o tipo dá o sentido); em Ajuste é a variação, com sinal
/// (positiva soma, negativa tira).
/// </summary>
public sealed record ItemDeMovimentacaoRequest(Guid SkuId, int Quantidade);

/// <summary>Movimenta vários tamanhos de um mesmo produto de uma vez, no mesmo lançamento. Não vale <c>EstoqueInicial</c>.</summary>
public sealed record MovimentarRequest(Guid ProdutoId, TipoDeMovimentacao Tipo, string? Observacao, IReadOnlyList<ItemDeMovimentacaoRequest> Itens);

public enum FalhaDeMovimentacao
{
    ProdutoNaoEncontrado,
    SkuInvalido,
    SaldoInsuficiente,
    Conflito,
}

/// <summary><c>Tamanho</c> diz em qual tamanho o saldo não basta (só em <c>SaldoInsuficiente</c>).</summary>
public sealed record ResultadoDeMovimentacao(ProdutoDto? Valor, FalhaDeMovimentacao? Falha, string? Tamanho = null)
{
    public bool Sucesso => Falha is null;

    public static ResultadoDeMovimentacao Ok(ProdutoDto valor) => new(valor, null);

    public static ResultadoDeMovimentacao Erro(FalhaDeMovimentacao falha, string? tamanho = null) => new(null, falha, tamanho);
}

public interface IEstoqueService
{
    Task<PaginaDeResultado<SaldoResumoDto>> ListarSaldosAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<PaginaDeResultado<MovimentacaoResumoDto>> ListarMovimentacoesAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Aplica a movimentação e devolve o produto com os saldos novos.</summary>
    Task<ResultadoDeMovimentacao> MovimentarAsync(MovimentarRequest dados, CancellationToken ct);
}

/// <summary>Uma variação de um SKU num lote: <c>Quantidade</c> é sempre positiva, e o tipo (saída tira; entrada e devolução somam) dá o sentido.</summary>
public sealed record MovimentoDeSku(Guid SkuId, TipoDeMovimentacao Tipo, int Quantidade);

/// <summary>O SKU em que o saldo não bastava: o que havia e o que se pediu.</summary>
public sealed record SkuSemSaldo(Guid SkuId, int Disponivel, int Pedido);

public enum FalhaDeLote
{
    /// <summary>Algum SKU não existe nesta empresa, ou o lote tem tipo ou quantidade que não valem.</summary>
    SkuInvalido,

    /// <summary>A saída passa do saldo e a empresa não permite saldo negativo. <c>SemSaldo</c> diz quais SKUs.</summary>
    SaldoInsuficiente,

    /// <summary>Outra movimentação gravou o mesmo SKU no meio: nada foi aplicado e a operação deve ser repetida.</summary>
    Conflito,
}

public sealed record ResultadoDoLote(FalhaDeLote? Falha, IReadOnlyList<SkuSemSaldo> SemSaldo)
{
    public bool Sucesso => Falha is null;

    public static ResultadoDoLote Ok() => new(null, []);

    public static ResultadoDoLote Erro(FalhaDeLote falha, IReadOnlyList<SkuSemSaldo>? semSaldo = null) => new(falha, semSaldo ?? []);
}

/// <summary>
/// Movimenta o saldo de vários SKUs (de produtos diferentes) de uma vez, ligado a um documento de origem (venda, ficha...). Não abre
/// transação: precisa de uma aberta pelo chamador, que a confirma ou desfaz junto com o documento. Lança tudo ou nada.
/// </summary>
public interface IMovimentadorDeEstoque
{
    /// <param name="permitirSaldoNegativo">A saída pode passar do saldo (a política da empresa para venda sem estoque). Fora isso, o saldo nunca fica negativo.</param>
    Task<ResultadoDoLote> AplicarAsync(IReadOnlyList<MovimentoDeSku> movimentos, string origemTipo, Guid origemId, string? observacao, bool permitirSaldoNegativo, CancellationToken ct);
}
