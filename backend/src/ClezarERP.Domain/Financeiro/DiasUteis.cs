namespace ClezarERP.Domain.Financeiro;

/// <summary>
/// Dias úteis sem calendário de feriados: só sábado e domingo ficam de fora. Quando houver feriados, é aqui que entram.
/// </summary>
public static class DiasUteis
{
    public static bool EhUtil(DateOnly data) => data.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday);

    /// <summary>A própria data, se for útil; senão, a segunda-feira seguinte.</summary>
    public static DateOnly ProximoUtil(DateOnly data)
    {
        while (!EhUtil(data))
        {
            data = data.AddDays(1);
        }

        return data;
    }

    /// <summary>Soma dias úteis a partir da data. Zero devolve a própria data, mesmo que caia no fim de semana.</summary>
    public static DateOnly Somar(DateOnly data, int dias)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(dias);
        for (var restantes = dias; restantes > 0;)
        {
            data = data.AddDays(1);
            if (EhUtil(data))
            {
                restantes--;
            }
        }

        return data;
    }
}
