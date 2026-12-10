using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Impressao;

/// <summary>
/// O formato de uma impressão (ADR 0026): vale para um <see cref="Tipo"/> de documento (venda, encomenda...). A
/// <see cref="Configuracao"/> é o JSON que o desktop lê e grava: o servidor guarda e devolve, sem interpretar.
/// </summary>
public sealed class EspelhoDeImpressao : CadastroComNome
{
    public string Tipo { get; set; } = "";

    /// <summary>O que abre primeiro na pré-visualização. No máximo um por tipo.</summary>
    public bool Padrao { get; set; }

    public string Configuracao { get; set; } = "{}";
}
