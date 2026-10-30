namespace ClezarERP.Api.Infraestrutura.Observabilidade;

internal static partial class Mensagens
{
    [LoggerMessage(Level = LogLevel.Information, Message = "Migrations aplicadas.")]
    public static partial void MigracoesAplicadas(ILogger logger);
}
