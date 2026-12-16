using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Identidade;

/// <summary>
/// Teste de arquitetura das rotas: cada endpoint declara a política que o protege. Quem esquece o atributo cai na política padrão
/// (autenticado, mas sem exigir empresa na sessão), e um endpoint de negócio nessa situação quebraria com erro 500 em vez de recusar.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class PoliticasDeAcessoTests(PostgresFixture postgres)
{
    /// <summary>Rotas que não são de negócio e por isso não pedem empresa na sessão. Rota nova aqui exige decisão consciente.</summary>
    private static readonly Dictionary<string, string?> ForaDoNegocio = new()
    {
        ["/api/auth/trocar-senha"] = PoliticasDeSeguranca.ApenasAutenticado,
        // Escolhas pessoais (atalhos de teclado): seguem o usuário, em qualquer empresa.
        ["/api/conta/atalhos"] = PoliticasDeSeguranca.ApenasAutenticado,
        // A foto da conta, como os atalhos: é do usuário.
        ["/api/conta/foto"] = PoliticasDeSeguranca.ApenasAutenticado,
        // Troca de empresa: autenticado e sem pendência de senha, mas ainda sem empresa na sessão (é aqui que ela é escolhida).
        ["/api/auth/empresa"] = null,
    };

    /// <summary>Dentro de /api/administracao, o que é da empresa e não da plataforma (o resto exige o administrador).</summary>
    private static readonly string[] DaEmpresa = ["/api/administracao/auditoria", "/api/administracao/minha-empresa"];

    [Fact]
    public async Task Todo_endpoint_de_negocio_exige_empresa_e_todo_endpoint_admin_exige_administrador()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        var endpoints = api.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(e => e.Metadata.GetMetadata<IAllowAnonymous>() is null)
            .ToList();
        Assert.NotEmpty(endpoints);

        var erros = new List<string>();
        foreach (var endpoint in endpoints)
        {
            var rota = "/" + endpoint.RoutePattern.RawText!.TrimStart('/');
            var politicas = endpoint.Metadata.OfType<IAuthorizeData>().Select(a => a.Policy).Where(p => p is not null).Distinct().ToList();
            var politica = politicas.LastOrDefault();

            if (ForaDoNegocio.TryGetValue(rota, out var esperada))
            {
                if (politica != esperada)
                {
                    erros.Add($"{rota}: esperava a política '{esperada ?? "(padrão)"}' e achou '{politica ?? "(padrão)"}'");
                }

                continue;
            }

            var doAdministrador = rota.StartsWith("/api/administracao/", StringComparison.Ordinal) && !DaEmpresa.Any(p => rota.StartsWith(p, StringComparison.Ordinal));
            var esperadaPorRota = doAdministrador ? PoliticasDeSeguranca.Administrador : PoliticasDeSeguranca.ComEmpresa;
            if (politica != esperadaPorRota)
            {
                erros.Add($"{rota}: esperava a política '{esperadaPorRota}' e achou '{politica ?? "(padrão)"}'");
            }
        }

        Assert.True(erros.Count == 0, "Endpoints sem a política certa:\n" + string.Join('\n', erros));
    }
}
