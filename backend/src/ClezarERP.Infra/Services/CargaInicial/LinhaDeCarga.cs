using System.Globalization;
using ClezarERP.Application.Estoque.Importacao;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>Uma linha da planilha lida pelo nome da coluna. O que não se entende vira erro da linha, e o valor volta nulo.</summary>
public sealed class LinhaDeCarga(int numero, IReadOnlyDictionary<string, string> celulas, ICollection<ErroDaImportacaoDto> erros)
{
    // A API roda sem dados de cultura (globalização invariante): o formato brasileiro é descrito aqui.
    private static readonly NumberFormatInfo Brasil = new() { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };
    private static readonly string[] FormatosDeData = ["dd/MM/yyyy", "d/M/yyyy", "yyyy-MM-dd"];

    public int Numero { get; } = numero;

    public string? Texto(string coluna) => celulas.TryGetValue(coluna, out var valor) && !string.IsNullOrWhiteSpace(valor) ? valor.Trim() : null;

    public void Erro(string? coluna, string mensagem) => erros.Add(new ErroDaImportacaoDto(Numero, coluna, mensagem));

    public string? Obrigatorio(string coluna)
    {
        var texto = Texto(coluna);
        if (texto is null)
        {
            Erro(coluna, "Preencha esta coluna.");
        }

        return texto;
    }

    /// <summary>"1.234,56" ou "1234.56"; vazio é nulo.</summary>
    public decimal? Valor(string coluna)
    {
        if (Texto(coluna) is not { } texto)
        {
            return null;
        }

        texto = texto.Replace("R$", "", StringComparison.OrdinalIgnoreCase).Trim();
        var formato = texto.Contains(',', StringComparison.Ordinal) ? Brasil : NumberFormatInfo.InvariantInfo;
        if (decimal.TryParse(texto, NumberStyles.AllowDecimalPoint | NumberStyles.AllowThousands, formato, out var valor) && valor is >= 0 and <= 9_999_999m)
        {
            return decimal.Round(valor, 2);
        }

        Erro(coluna, "Valor inválido (use 1234,56).");
        return null;
    }

    public decimal? ValorPositivo(string coluna)
    {
        var valor = Valor(coluna);
        if (valor is > 0)
        {
            return valor;
        }

        if (valor is not null || Texto(coluna) is null)
        {
            Erro(coluna, "Informe um valor maior que zero.");
        }

        return null;
    }

    public int? Quantidade(string coluna)
    {
        if (int.TryParse(Texto(coluna), NumberStyles.None, CultureInfo.InvariantCulture, out var n) && n is > 0 and <= 999_999)
        {
            return n;
        }

        Erro(coluna, "Informe uma quantidade inteira maior que zero.");
        return null;
    }

    /// <summary>dd/mm/aaaa, aaaa-mm-dd ou o número que o Excel guarda numa célula de data; vazio é nulo.</summary>
    public DateOnly? Data(string coluna)
    {
        if (Texto(coluna) is not { } texto)
        {
            return null;
        }

        if (DateOnly.TryParseExact(texto, FormatosDeData, CultureInfo.InvariantCulture, DateTimeStyles.None, out var data))
        {
            return data;
        }

        if (int.TryParse(texto, NumberStyles.None, CultureInfo.InvariantCulture, out var serial) && serial is > 20_000 and < 80_000)
        {
            return DateOnly.FromDateTime(DateTime.FromOADate(serial));
        }

        Erro(coluna, "Data inválida (use dd/mm/aaaa).");
        return null;
    }

    public DateOnly? DataObrigatoria(string coluna)
    {
        if (Texto(coluna) is null)
        {
            Erro(coluna, "Preencha esta coluna.");
            return null;
        }

        return Data(coluna);
    }
}
