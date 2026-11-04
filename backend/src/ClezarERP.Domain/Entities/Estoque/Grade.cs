using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Conjunto ordenado de tamanhos (ex.: "Adulto": P, M, G, GG). O produto escolhe uma grade e dela saem os seus SKUs.
/// O nome é único por empresa, sem diferenciar maiúsculas de minúsculas. Com histórico não é excluída: é desativada.
/// </summary>
public sealed class Grade : EntidadeTenant
{
    public string Nome { get; set; } = "";

    public bool Ativo { get; set; } = true;

    public List<Tamanho> Tamanhos { get; set; } = [];
}
