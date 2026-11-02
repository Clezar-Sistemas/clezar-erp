namespace ClezarERP.Infra.Listagem;

/// <summary>Conversões de texto da query para o valor do filtro, usadas em <see cref="MapaDeListagem{T}.FiltroIgual{TValor}"/>.</summary>
public static class ConversoresDeFiltro
{
    public static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);
}
