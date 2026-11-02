using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ClezarERP.Tests.Infra;

/// <summary>API real em memória, falando com o Postgres do container como o papel clezar_app.</summary>
public sealed class ApiFactory(string connectionString, int limiteAuthPorMinuto = 1000, bool bootstrap = true, string? pastaDeUpdates = null) : WebApplicationFactory<Program>
{
    public LogsCapturados Logs { get; } = new();

    public const string AdminLogin = "admin-bootstrap";

    public const string AdminSenhaInicial = "Senha-Inicial-123";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        builder.UseEnvironment("Development");
        builder.ConfigureServices(services => services.AddSingleton<Serilog.Core.ILogEventSink>(Logs));
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.UseSetting("Jwt:Key", "chave-de-teste-com-mais-de-trinta-e-dois-bytes-0123456789");
        builder.UseSetting("RateLimit:Auth:PorMinuto", limiteAuthPorMinuto.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (pastaDeUpdates is not null)
        {
            builder.UseSetting("Updates:Directory", pastaDeUpdates);
        }

        if (bootstrap)
        {
            builder.UseSetting("Bootstrap:Login", AdminLogin);
            builder.UseSetting("Bootstrap:Senha", AdminSenhaInicial);
        }
    }
}
