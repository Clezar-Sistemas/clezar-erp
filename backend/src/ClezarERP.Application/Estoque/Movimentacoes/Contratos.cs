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
