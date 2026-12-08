namespace ClezarERP.Application.Estoque.Consultas;

/// <summary>Um produto com peça em estoque. <c>ValorAoCusto</c> é nulo sem custo cadastrado; <c>DiasSemVender</c> conta da última venda, ou do cadastro.</summary>
public sealed record LinhaDaPosicaoDto(Guid ProdutoId, string Referencia, string Produto, int Pecas, decimal? ValorAoCusto, decimal ValorNoVarejo, DateOnly? UltimaVenda, int DiasSemVender);

public sealed record PosicaoDoEstoqueDto(int Pecas, decimal ValorAoCusto, decimal ValorNoVarejo, int ProdutosSemCusto, IReadOnlyList<LinhaDaPosicaoDto> Produtos);

public interface IConsultasDeEstoqueService
{
    /// <summary>Quanto vale o que está em estoque, do produto parado há mais tempo para o mais recente.</summary>
    Task<PosicaoDoEstoqueDto> PosicaoAsync(CancellationToken ct);
}
