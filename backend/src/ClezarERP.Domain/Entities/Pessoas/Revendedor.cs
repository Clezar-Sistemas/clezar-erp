namespace ClezarERP.Domain.Entities.Pessoas;

/// <summary>
/// Revendedor da empresa: quem leva mercadoria em ficha (consignação) e acerta depois. Não é um <see cref="Cliente"/>.
/// </summary>
public class Revendedor : Pessoa
{
    /// <summary>Comissão (0 a 100%) que a ficha nova deste revendedor já traz preenchida; continua editável em cada ficha. Nulo = sem padrão.</summary>
    public decimal? ComissaoPadrao { get; set; }
}
