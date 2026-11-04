using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Produto × Tamanho: a unidade de saldo e de venda. Não tem código próprio. É criado com o produto (um por tamanho da
/// grade) e quando a grade ganha um tamanho; com movimentação não é excluído (o tamanho só sai da grade se nunca se moveu).
/// </summary>
public sealed class Sku : EntidadeTenant
{
    public Guid ProdutoId { get; set; }

    public Produto Produto { get; set; } = null!;

    public Guid TamanhoId { get; set; }

    public Tamanho Tamanho { get; set; } = null!;

    /// <summary>Nulo enquanto o SKU nunca teve movimentação (saldo zero).</summary>
    public SaldoEstoque? Saldo { get; set; }
}
