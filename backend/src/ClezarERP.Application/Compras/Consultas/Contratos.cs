using ClezarERP.Application.Compras.Registros;

namespace ClezarERP.Application.Compras.Consultas;

/// <summary>O que se comprou de um fornecedor no período (só compras registradas, sem as canceladas).</summary>
public sealed record LinhaDeFornecedorDto(Guid FornecedorId, string Fornecedor, int Compras, decimal Total, DateOnly UltimaCompra);

public sealed record ComprasPorFornecedorDto(DateOnly De, DateOnly Ate, int TotalDeCompras, decimal Total, IReadOnlyList<LinhaDeFornecedorDto> Fornecedores);

/// <summary>O quanto já se comprou de um fornecedor, em toda a história (só compras registradas).</summary>
public sealed record ResumoDoFornecedorDto(int Compras, decimal TotalComprado, DateOnly? UltimaCompra);

public interface IConsultasDeComprasService
{
    /// <summary>Compras registradas por fornecedor, do maior total para o menor. Sem datas, do começo do mês até hoje; no máximo 366 dias.</summary>
    Task<ResultadoDeCompra<ComprasPorFornecedorDto>> PorFornecedorAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    Task<ResumoDoFornecedorDto> ResumoDoFornecedorAsync(Guid fornecedorId, CancellationToken ct);
}
