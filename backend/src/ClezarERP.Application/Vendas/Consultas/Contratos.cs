using ClezarERP.Application.Vendas.Registros;

namespace ClezarERP.Application.Vendas.Consultas;

/// <summary><c>Custo</c> e <c>Margem</c> ficam nulos quando alguma peça foi vendida sem custo cadastrado.</summary>
public sealed record LinhaDeProdutoVendidoDto(Guid ProdutoId, string Referencia, string Produto, int Pecas, decimal Total, decimal? Custo, decimal? Margem);

/// <summary>
/// O que se vendeu de cada produto no período (só vendas geradas), com os descontos repartidos. <c>Margem</c> soma só os produtos com custo;
/// <c>ProdutosSemCusto</c> diz quantos ficaram de fora.
/// </summary>
public sealed record VendasPorProdutoDto(DateOnly De, DateOnly Ate, int Pecas, decimal Total, decimal Margem, int ProdutosSemCusto, IReadOnlyList<LinhaDeProdutoVendidoDto> Produtos);

public sealed record VendasDoDiaDto(DateOnly Data, int Vendas, decimal Total);

public sealed record VendasDoClienteDto(Guid? PessoaId, string Pessoa, int Vendas, decimal Total);

public sealed record RecebimentoPorMeioDto(string Meio, decimal Total);

/// <summary>As vendas do período por dia, por quem comprou e por meio de pagamento, já sem o que foi devolvido.</summary>
public sealed record ResumoDeVendasDto(DateOnly De, DateOnly Ate, int Vendas, decimal Total, decimal TicketMedio, IReadOnlyList<VendasDoDiaDto> PorDia, IReadOnlyList<VendasDoClienteDto> PorCliente, IReadOnlyList<RecebimentoPorMeioDto> PorMeio);

/// <summary>Quanto o cliente (ou o revendedor) já comprou, em toda a história (só vendas geradas).</summary>
public sealed record ResumoDoClienteDto(int Vendas, decimal TotalComprado, DateOnly? UltimaCompra);

public interface IConsultasDeVendasService
{
    /// <summary>Do mais vendido (em valor) para o menos. Sem datas, do começo do mês até hoje; no máximo 366 dias.</summary>
    Task<ResultadoDeVenda<VendasPorProdutoDto>> PorProdutoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    /// <summary>Sem datas, do começo do mês até hoje; no máximo 366 dias.</summary>
    Task<ResultadoDeVenda<ResumoDeVendasDto>> ResumoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    Task<ResumoDoClienteDto> ResumoDoClienteAsync(Guid pessoaId, CancellationToken ct);
}
