namespace ClezarERP.Domain.Documentos;

/// <summary>
/// Validação e formatação de documentos brasileiros. Tudo é guardado só com dígitos; a máscara é apresentação.
/// Os casos de teste ficam em docs/testes/documentos.json e valem igualmente para o desktop.
/// </summary>
public static class Documentos
{
    public static string SoDigitos(string? texto) => new([.. (texto ?? "").Where(char.IsAsciiDigit)]);

    public static bool CpfValido(string? texto)
    {
        var d = SoDigitos(texto);
        if (d.Length != 11 || d.Distinct().Count() == 1)
        {
            return false;
        }

        return d[9] == DigitoCpf(d[..9]) && d[10] == DigitoCpf(d[..10]);
    }

    public static bool CnpjValido(string? texto)
    {
        var d = SoDigitos(texto);
        if (d.Length != 14 || d.Distinct().Count() == 1)
        {
            return false;
        }

        return d[12] == DigitoCnpj(d[..12]) && d[13] == DigitoCnpj(d[..13]);
    }

    /// <summary>CPF (11 dígitos) ou CNPJ (14 dígitos) válido.</summary>
    public static bool CpfOuCnpjValido(string? texto) => CpfValido(texto) || CnpjValido(texto);

    public static bool CepValido(string? texto) => SoDigitos(texto).Length == 8 && (texto ?? "").All(c => char.IsAsciiDigit(c) || c == '-');

    /// <summary>Telefone com DDD: 10 dígitos (fixo) ou 11 (celular, começa com 9 depois do DDD).</summary>
    public static bool TelefoneValido(string? texto)
    {
        var d = SoDigitos(texto);
        if (d.Length is not (10 or 11) || d[0] == '0' || d[1] == '0')
        {
            return false;
        }

        return d.Length == 11 ? d[2] == '9' : d[2] is >= '2' and <= '9';
    }

    public static string FormatarCpf(string digitos) => digitos.Length == 11 ? $"{digitos[..3]}.{digitos[3..6]}.{digitos[6..9]}-{digitos[9..]}" : digitos;

    public static string FormatarCnpj(string digitos) =>
        digitos.Length == 14 ? $"{digitos[..2]}.{digitos[2..5]}.{digitos[5..8]}/{digitos[8..12]}-{digitos[12..]}" : digitos;

    public static string FormatarDocumento(string? digitos) => (digitos ?? "") switch
    {
        { Length: 11 } d => FormatarCpf(d),
        { Length: 14 } d => FormatarCnpj(d),
        var d => d,
    };

    public static string FormatarCep(string digitos) => digitos.Length == 8 ? $"{digitos[..5]}-{digitos[5..]}" : digitos;

    public static string FormatarTelefone(string digitos) => digitos.Length switch
    {
        10 => $"({digitos[..2]}) {digitos[2..6]}-{digitos[6..]}",
        11 => $"({digitos[..2]}) {digitos[2..7]}-{digitos[7..]}",
        _ => digitos,
    };

    private static char DigitoCpf(string baseDigitos)
    {
        var soma = 0;
        for (var i = 0; i < baseDigitos.Length; i++)
        {
            soma += (baseDigitos[i] - '0') * (baseDigitos.Length + 1 - i);
        }

        var resto = soma * 10 % 11;
        return (char)('0' + (resto == 10 ? 0 : resto));
    }

    private static char DigitoCnpj(string baseDigitos)
    {
        int[] pesos = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        var deslocamento = pesos.Length - baseDigitos.Length;
        var soma = 0;
        for (var i = 0; i < baseDigitos.Length; i++)
        {
            soma += (baseDigitos[i] - '0') * pesos[i + deslocamento];
        }

        var resto = soma % 11;
        return (char)('0' + (resto < 2 ? 0 : 11 - resto));
    }
}
