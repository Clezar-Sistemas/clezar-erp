namespace ClezarERP.Infra.Services.Comum;

/// <summary>
/// O relógio do sistema com o fuso de Brasília: "hoje" (atraso, vencimento, fluxo de caixa) é o dia de Brasília e não o do servidor, que
/// em nuvem costuma estar em UTC e viraria o dia às 21h. Só o fuso local muda; o horário universal segue igual.
/// </summary>
public sealed class RelogioDoBrasil : TimeProvider
{
    public static RelogioDoBrasil Instancia { get; } = new();

    private static readonly TimeZoneInfo Brasilia = Procurar();

    public override TimeZoneInfo LocalTimeZone => Brasilia;

    /// <summary>O dia de hoje em Brasília.</summary>
    public static DateOnly Hoje(TimeProvider relogio) => DateOnly.FromDateTime(relogio.GetLocalNow().DateTime);

    private static TimeZoneInfo Procurar()
    {
        // O nome do Linux/macOS e o do Windows para o mesmo fuso.
        foreach (var id in new[] { "America/Sao_Paulo", "E. South America Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        // Sem banco de fusos na máquina: Brasília é UTC-3 o ano todo desde 2019.
        return TimeZoneInfo.CreateCustomTimeZone("Brasilia", TimeSpan.FromHours(-3), "Brasília", "Brasília");
    }
}
