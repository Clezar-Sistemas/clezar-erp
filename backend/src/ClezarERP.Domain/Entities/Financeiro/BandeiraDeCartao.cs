namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Bandeira do cartão, na classificação da nota fiscal (campo <c>tBand</c> da NF-e). <see cref="Qualquer"/> não é bandeira:
/// é a taxa que vale quando a venda não informa a bandeira (ou quando não há taxa específica para ela).
/// </summary>
public enum BandeiraDeCartao
{
    Qualquer,
    Visa,
    Mastercard,
    Elo,
    Hipercard,
    Amex,
    Sorocred,
    Diners,
    Aura,
    Cabal,
    Outras,
}

public static class BandeiraDeCartaoExtensoes
{
    /// <summary>Código da bandeira na NF-e (<c>tBand</c>). Para "qualquer bandeira" não há código: vale "99" (outros).</summary>
    public static string CodigoNfe(this BandeiraDeCartao bandeira) => bandeira switch
    {
        BandeiraDeCartao.Visa => "01",
        BandeiraDeCartao.Mastercard => "02",
        BandeiraDeCartao.Amex => "03",
        BandeiraDeCartao.Sorocred => "04",
        BandeiraDeCartao.Diners => "05",
        BandeiraDeCartao.Elo => "06",
        BandeiraDeCartao.Hipercard => "07",
        BandeiraDeCartao.Aura => "08",
        BandeiraDeCartao.Cabal => "09",
        BandeiraDeCartao.Qualquer or BandeiraDeCartao.Outras => "99",
        _ => throw new ArgumentOutOfRangeException(nameof(bandeira)),
    };
}
