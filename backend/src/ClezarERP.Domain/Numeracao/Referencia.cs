using System.Globalization;

namespace ClezarERP.Domain.Numeracao;

/// <summary>
/// A referência visual (ENC-000002) é só apresentação: o que vale é o número, guardado separado do prefixo.
/// Trocar o prefixo da empresa muda a exibição sem mexer em nenhum registro.
/// </summary>
public static class Referencia
{
    private const int DigitosMinimos = 6;

    public static string Formatar(string prefixo, long numero)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(prefixo);
        ArgumentOutOfRangeException.ThrowIfLessThan(numero, 1);
        return $"{prefixo.Trim().ToUpperInvariant()}-{numero.ToString(CultureInfo.InvariantCulture).PadLeft(DigitosMinimos, '0')}";
    }

    /// <summary>
    /// Aceita o número simples ("2", "000002") ou a referência com o prefixo da empresa ("ENC-000002").
    /// Um prefixo diferente do esperado não casa, para a busca por ENC não achar uma venda VEN.
    /// </summary>
    public static bool TentarInterpretar(string? texto, string prefixoEsperado, out long numero)
    {
        numero = 0;
        var valor = texto?.Trim();
        if (string.IsNullOrEmpty(valor))
        {
            return false;
        }

        var corte = valor.IndexOf('-', StringComparison.Ordinal);
        if (corte >= 0)
        {
            if (!string.Equals(valor[..corte], prefixoEsperado.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            valor = valor[(corte + 1)..];
        }

        return long.TryParse(valor, NumberStyles.None, CultureInfo.InvariantCulture, out numero) && numero >= 1;
    }
}
