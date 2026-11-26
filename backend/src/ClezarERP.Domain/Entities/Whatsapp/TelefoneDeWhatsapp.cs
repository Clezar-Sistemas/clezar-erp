namespace ClezarERP.Domain.Entities.Whatsapp;

/// <summary>
/// O mesmo celular brasileiro aparece com e sem o nono dígito (o WhatsApp guarda contas antigas sem ele). A conversa usa uma forma só,
/// e a ligação com o cadastro de clientes procura todas.
/// </summary>
public static class TelefoneDeWhatsapp
{
    private const string Brasil = "55";

    /// <summary>Recebe só dígitos com DDI (como o WhatsApp informa) e põe o nono dígito no celular brasileiro que veio sem ele.</summary>
    public static string Canonico(string digitos)
    {
        ArgumentNullException.ThrowIfNull(digitos);

        return digitos.Length == 12 && digitos.StartsWith(Brasil, StringComparison.Ordinal) && digitos[4] >= '6'
            ? $"{digitos[..4]}9{digitos[4..]}"
            : digitos;
    }

    /// <summary>O telefone de um cadastro (só dígitos, com ou sem o 55) na forma que a conversa usa.</summary>
    public static string DoCadastro(string digitos)
    {
        ArgumentNullException.ThrowIfNull(digitos);

        return Canonico(digitos.Length is 10 or 11 ? Brasil + digitos : digitos);
    }

    /// <summary>As formas em que o telefone pode estar gravado: com e sem o 55, com e sem o nono dígito.</summary>
    public static IReadOnlyList<string> Variantes(string canonico)
    {
        ArgumentNullException.ThrowIfNull(canonico);

        var formas = new List<string> { canonico };
        if (!canonico.StartsWith(Brasil, StringComparison.Ordinal) || canonico.Length is not (12 or 13))
        {
            return formas;
        }

        if (canonico.Length == 13 && canonico[4] == '9')
        {
            formas.Add(canonico[..4] + canonico[5..]);
        }

        formas.AddRange(formas.Select(f => f[2..]).ToList());
        return formas;
    }
}
