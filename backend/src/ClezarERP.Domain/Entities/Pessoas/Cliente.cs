using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Pessoas;

/// <summary>
/// Cliente da empresa (quem compra). Quem leva mercadoria em ficha é <see cref="Revendedor"/>, outro cadastro.
/// </summary>
public class Cliente : Pessoa, IComFoto
{
    /// <summary>Chave da foto no armazenamento (ADR 0008); nula sem foto.</summary>
    public string? FotoChave { get; set; }
}
