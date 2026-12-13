using System.Globalization;
using ClezarERP.Application.Estoque.Importacao;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>O texto de uma célula interpretado conforme o tipo da coluna.</summary>
internal static class ValoresDaPlanilha
{
    public static string Texto(LinhaDeImportacaoDto linha, string coluna) =>
        linha.Valores is not null && linha.Valores.TryGetValue(coluna, out var valor) ? (valor ?? "").Trim() : "";

    /// <summary>Os nomes de uma célula que aceita vários, separados por ponto e vírgula.</summary>
    public static List<string> Nomes(string texto, bool varios) =>
        varios
            ? [.. texto.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct(StringComparer.OrdinalIgnoreCase)]
            : texto.Length > 0 ? [texto] : [];

    /// <summary>O valor no tipo da coluna; texto vazio é nulo (menos o sim/não, que é não). Devolve o motivo quando não dá.</summary>
    public static string? Converter(TipoDeColuna tipo, string texto, out object? valor)
    {
        valor = null;
        switch (tipo)
        {
            case TipoDeColuna.SimNao:
                valor = SimOuNao(texto);
                return valor is null ? "Use sim ou não." : null;
            case TipoDeColuna.Decimal:
                if (texto.Length == 0)
                {
                    return null;
                }

                valor = Dinheiro(texto);
                return valor is null ? "O valor deve ser de 0 a 999.999,99, com até 2 casas." : null;
            case TipoDeColuna.Inteiro:
                if (texto.Length == 0)
                {
                    return null;
                }

                var semCasas = texto.Replace(",0", "", StringComparison.Ordinal).Replace(".0", "", StringComparison.Ordinal);
                if (!int.TryParse(semCasas, NumberStyles.None, CultureInfo.InvariantCulture, out var numero) || numero > 99_999)
                {
                    return "Use um número inteiro de 0 a 99999.";
                }

                valor = numero;
                return null;
            default:
                valor = texto;
                return null;
        }
    }

    /// <summary>Dinheiro à brasileira ("12,50", "1.234,50") ou com ponto decimal ("12.5"): até 2 casas, de 0 a 999.999,99.</summary>
    public static decimal? Dinheiro(string texto)
    {
        var t = texto.Trim().Replace("R$", "", StringComparison.OrdinalIgnoreCase).Replace(" ", "", StringComparison.Ordinal);
        t = t.Contains(',', StringComparison.Ordinal) ? t.Replace(".", "", StringComparison.Ordinal).Replace(',', '.') : t;
        return decimal.TryParse(t, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var valor) && valor >= 0 && valor <= 999_999.99m && valor == decimal.Round(valor, 2)
            ? valor
            : null;
    }

    private static object? SimOuNao(string texto) => texto.ToLowerInvariant() switch
    {
        "" or "n" or "nao" or "não" or "0" or "false" or "falso" or "aberto" or "aberta" => false,
        "s" or "sim" or "1" or "true" or "verdadeiro" or "x" or "fechado" or "fechada" => true,
        _ => null,
    };
}
