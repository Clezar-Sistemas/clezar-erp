using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Banco ou instituição de pagamento do Brasil, na lista do Banco Central. É igual para todas as empresas: não tem
/// <c>empresa_id</c>, ninguém cadastra nem altera pela aplicação, e a lista vem pronta pela migration. A conta bancária de
/// cada empresa aponta para ele.
/// </summary>
public sealed class Banco : EntidadeBase
{
    /// <summary>Código de compensação (COMPE), 3 dígitos. Único.</summary>
    public string Codigo { get; set; } = "";

    /// <summary>Identificador no sistema de pagamentos (8 dígitos).</summary>
    public string Ispb { get; set; } = "";

    public string Nome { get; set; } = "";
}
