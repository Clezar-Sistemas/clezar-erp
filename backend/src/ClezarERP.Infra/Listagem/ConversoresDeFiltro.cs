namespace ClezarERP.Infra.Listagem;

/// <summary>Conversões de texto da query para o valor do filtro, usadas em <see cref="MapaDeListagem{T}.FiltroIgual{TValor}"/>.</summary>
public static class ConversoresDeFiltro
{
    public static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    /// <summary>Aceita o nome do valor da enumeração ("Receita"), sem diferenciar maiúsculas; número solto é recusado.</summary>
    public static (bool Ok, TEnum Valor) Enumeracao<TEnum>(string texto)
        where TEnum : struct, Enum =>
        Enum.TryParse<TEnum>(texto, ignoreCase: true, out var valor) && Enum.IsDefined(valor) && !int.TryParse(texto, out _) ? (true, valor) : (false, default);
}
