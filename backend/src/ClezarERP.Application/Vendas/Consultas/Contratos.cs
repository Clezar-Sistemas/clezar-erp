using ClezarERP.Application.Vendas.Registros;

namespace ClezarERP.Application.Vendas.Consultas;

public sealed record LinhaDeProdutoVendidoDto(Guid ProdutoId, string Referencia, string Produto, int Pecas, decimal Total);

/// <summary>O que se vendeu de cada produto no período (só vendas geradas, sem as canceladas), com o total já descontado.</summary>
public sealed record VendasPorProdutoDto(DateOnly De, DateOnly Ate, int Pecas, decimal Total, IReadOnlyList<LinhaDeProdutoVendidoDto> Produtos);

/// <summary>Quanto o cliente (ou o revendedor) já comprou, em toda a história (só vendas geradas).</summary>
public sealed record ResumoDoClienteDto(int Vendas, decimal TotalComprado, DateOnly? UltimaCompra);

public interface IConsultasDeVendasService
{
    /// <summary>Do mais vendido (em valor) para o menos. Sem datas, do começo do mês até hoje; no máximo 366 dias.</summary>
    Task<ResultadoDeVenda<VendasPorProdutoDto>> PorProdutoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    Task<ResumoDoClienteDto> ResumoDoClienteAsync(Guid pessoaId, CancellationToken ct);
}
