using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Catalogo;

/// <summary>
/// O desenho de um catálogo em PDF (ADR 0020). O <see cref="Documento"/> é o JSON que o editor do desktop lê e grava: o
/// servidor guarda e devolve, sem interpretar o desenho.
/// </summary>
public sealed class ModeloDeCatalogo : CadastroComNome
{
    public string Documento { get; set; } = "{}";
}
