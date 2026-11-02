using ClezarERP.Api.Infraestrutura.Observabilidade;
using Serilog;
using Serilog.Formatting.Compact;

namespace ClezarERP.Api.Infraestrutura.Composicao;

internal static class LogDaAplicacao
{
    public static IHostBuilder UseLogDaAplicacao(this IHostBuilder host) => host.UseSerilog((contexto, services, log) =>
    {
        log.ReadFrom.Configuration(contexto.Configuration)
            .ReadFrom.Services(services)
            .Enrich.FromLogContext()
            .Destructure.With<MascaraDeSegredos>();

        if (contexto.HostingEnvironment.IsProduction())
        {
            log.WriteTo.Console(new CompactJsonFormatter());
        }
        else
        {
            log.WriteTo.Console();
        }
    });
}
