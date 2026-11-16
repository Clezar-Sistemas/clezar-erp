namespace ClezarERP.Domain.Financeiro;

public sealed record ParcelaCalculada(int Numero, DateOnly Vencimento, decimal Valor);

/// <summary>
/// Divide um valor em parcelas e define os vencimentos. Em centavos: o resto da divisão vai para a última parcela, e a soma das
/// parcelas é sempre o total.
/// </summary>
public static class Parcelamento
{
    public const int MaximoDeParcelas = 120;

    /// <summary>Parcelas de valores iguais em centavos, com o resto na última.</summary>
    public static IReadOnlyList<decimal> Dividir(decimal total, int parcelas)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(total, 0m);
        ArgumentOutOfRangeException.ThrowIfLessThan(parcelas, 1);

        var centavos = decimal.ToInt64(decimal.Round(total * 100m, 0, MidpointRounding.AwayFromZero));
        var parte = centavos / parcelas;
        var valores = new decimal[parcelas];
        for (var i = 0; i < parcelas; i++)
        {
            valores[i] = parte / 100m;
        }

        valores[^1] = (centavos - (parte * (parcelas - 1))) / 100m;
        return valores;
    }

    /// <summary>
    /// Uma parcela por mês, no mesmo dia do primeiro vencimento (o dia 31 vira o último dia dos meses menores). A primeira fica na
    /// data escolhida; as seguintes, se caírem no fim de semana, vão para a segunda-feira.
    /// </summary>
    public static IReadOnlyList<ParcelaCalculada> Mensais(decimal total, int parcelas, DateOnly primeiroVencimento)
    {
        var valores = Dividir(total, parcelas);
        return [.. valores.Select((valor, i) => new ParcelaCalculada(i + 1, i == 0 ? primeiroVencimento : DiasUteis.ProximoUtil(primeiroVencimento.AddMonths(i)), valor))];
    }

    /// <summary>
    /// Vencimentos por dias corridos (30/60/90): o primeiro daqui a <paramref name="primeiroEmDias"/> dias e os seguintes a cada
    /// <paramref name="intervaloEmDias"/>. Quem cair no fim de semana vai para a segunda-feira.
    /// </summary>
    public static IReadOnlyList<ParcelaCalculada> PorIntervalo(decimal total, int parcelas, DateOnly dataBase, int primeiroEmDias, int intervaloEmDias)
    {
        var valores = Dividir(total, parcelas);
        return [.. valores.Select((valor, i) => new ParcelaCalculada(i + 1, DiasUteis.ProximoUtil(dataBase.AddDays(primeiroEmDias + (i * intervaloEmDias))), valor))];
    }
}
