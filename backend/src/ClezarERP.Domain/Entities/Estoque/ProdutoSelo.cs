using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>Um selo num produto.</summary>
public sealed class ProdutoSelo : EntidadeTenant
{
    public Guid ProdutoId { get; set; }

    public Guid SeloId { get; set; }

    public Selo Selo { get; set; } = null!;
}
