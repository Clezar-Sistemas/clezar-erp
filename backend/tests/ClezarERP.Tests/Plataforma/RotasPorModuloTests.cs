using System.Reflection;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Tests.Plataforma;

/// <summary>
/// ADR 0030: o controller que mora na pasta de um módulo responde em <c>api/&lt;módulo&gt;/...</c>. A pasta é o namespace
/// (<c>ClezarERP.Api.Controllers.Estoque</c> → <c>api/estoque/</c>).
/// </summary>
public sealed class RotasPorModuloTests
{
    private const string BaseDosControllers = "ClezarERP.Api.Controllers.";

    [Fact]
    public void Controller_de_modulo_responde_em_api_modulo()
    {
        var erros = new List<string>();
        var controllers = typeof(Program).Assembly.GetTypes()
            .Where(t => t is { IsAbstract: false, IsClass: true } && typeof(ControllerBase).IsAssignableFrom(t))
            .Where(t => t.Namespace?.StartsWith(BaseDosControllers, StringComparison.Ordinal) == true)
            .ToList();
        Assert.NotEmpty(controllers);

        foreach (var tipo in controllers)
        {
            var modulo = tipo.Namespace![BaseDosControllers.Length..].ToLowerInvariant();
            var rotas = tipo.GetCustomAttributes<RouteAttribute>(inherit: false).Select(r => r.Template).ToList();
            if (rotas.Count == 0) erros.Add($"{tipo.Name} não declara [Route].");
            foreach (var rota in rotas.Where(r => r != $"api/{modulo}" && !r.StartsWith($"api/{modulo}/", StringComparison.Ordinal)))
                erros.Add($"{tipo.Name}: a rota \"{rota}\" deveria começar com \"api/{modulo}/\".");
        }

        Assert.True(erros.Count == 0, string.Join(Environment.NewLine, erros));
    }
}
