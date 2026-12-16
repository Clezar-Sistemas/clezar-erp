using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ClezarERP.Tests.Infra;

/// <summary>API real em memória, falando com o Postgres do container como o papel clezar_app.</summary>
public sealed class ApiFactory(string connectionString, int limiteAuthPorMinuto = 1000, bool bootstrap = true, Action<IServiceCollection>? servicos = null, string ambiente = "Development") : WebApplicationFactory<Program>
{
    public const int IteracoesDaSenha = 2_000;

    public LogsCapturados Logs { get; } = new();

    /// <summary>Pasta das imagens do teste (provedor Local), descartada junto com a API.</summary>
    public string PastaDeImagens { get; } = Path.Combine(Path.GetTempPath(), "clezar-testes-imagens", Guid.NewGuid().ToString("N"));

    /// <summary>Pasta de dados do teste (lista de bancos, chaves de proteção), descartada junto com a API.</summary>
    public string PastaDeDados { get; } = Path.Combine(Path.GetTempPath(), "clezar-testes-dados", Guid.NewGuid().ToString("N"));

    public const string AdminLogin = "admin-bootstrap";

    public const string AdminSenhaInicial = "Senha-Inicial-123";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        ArgumentNullException.ThrowIfNull(builder);
        builder.UseEnvironment(ambiente);
        builder.ConfigureServices(services =>
        {
            services.AddSingleton<Serilog.Core.ILogEventSink>(Logs);
            servicos?.Invoke(services);
        });
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.UseSetting("Jwt:Key", "chave-de-teste-com-mais-de-trinta-e-dois-bytes-0123456789");
        builder.UseSetting("Armazenamento:PastaLocal", PastaDeImagens);
        builder.UseSetting("Dados:Pasta", PastaDeDados);
        // Poucas voltas na senha: nos testes, cada usuário criado e cada login custariam 210 mil voltas de PBKDF2.
        builder.UseSetting("Seguranca:IteracoesDaSenha", IteracoesDaSenha.ToString(System.Globalization.CultureInfo.InvariantCulture));
        builder.UseSetting("Manutencao:FaxinaPeriodica", "false");
        builder.UseSetting("Manutencao:ContasRecorrentes", "false");
        builder.UseSetting("RateLimit:Auth:PorMinuto", limiteAuthPorMinuto.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (bootstrap)
        {
            builder.UseSetting("Bootstrap:Login", AdminLogin);
            builder.UseSetting("Bootstrap:Senha", AdminSenhaInicial);
        }
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            foreach (var pasta in new[] { PastaDeImagens, PastaDeDados }.Where(Directory.Exists))
            {
                Directory.Delete(pasta, true);
            }
        }
    }
}
