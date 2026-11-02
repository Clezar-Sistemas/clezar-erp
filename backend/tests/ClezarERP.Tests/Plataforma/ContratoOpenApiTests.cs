using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Plataforma;

/// <summary>
/// O contrato OpenAPI é versionado em docs/openapi/openapi.json e é a base dos clientes (TypeScript e Swift).
/// Mudou um endpoint ou DTO? Rode com ATUALIZAR_CONTRATO=1 e commite o arquivo.
/// </summary>
[Collection(PostgresCollection.Nome)]
public class ContratoOpenApiTests(PostgresFixture postgres)
{
    private static readonly JsonSerializerOptions Indentado = new() { WriteIndented = true };

    [Fact]
    public async Task Contrato_versionado_esta_atualizado()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        using var http = api.CreateClient();
        var bruto = await http.GetStringAsync(new Uri("/openapi/v1.json", UriKind.Relative));
        var atual = JsonSerializer.Serialize(JsonDocument.Parse(bruto).RootElement, Indentado).ReplaceLineEndings("\n") + "\n";

        var arquivo = Path.Combine(RaizDoRepositorio(), "docs", "openapi", "openapi.json");
        if (Environment.GetEnvironmentVariable("ATUALIZAR_CONTRATO") == "1")
        {
            await File.WriteAllTextAsync(arquivo, atual);
            return;
        }

        var versionado = (await File.ReadAllTextAsync(arquivo)).ReplaceLineEndings("\n");
        Assert.True(
            versionado == atual,
            "docs/openapi/openapi.json está desatualizado. Rode: ATUALIZAR_CONTRATO=1 dotnet test --filter Contrato_versionado e commite.");
    }

    private static string RaizDoRepositorio()
    {
        var pasta = new DirectoryInfo(AppContext.BaseDirectory);
        while (pasta is not null && !File.Exists(Path.Combine(pasta.FullName, "docs", "domain-brief.md")))
        {
            pasta = pasta.Parent;
        }

        return pasta?.FullName ?? throw new InvalidOperationException("Raiz do repositório não encontrada.");
    }
}
