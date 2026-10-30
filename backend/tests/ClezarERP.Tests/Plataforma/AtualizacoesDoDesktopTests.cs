using System.Net;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Plataforma;

[Collection(PostgresCollection.Nome)]
public sealed class AtualizacoesDoDesktopTests(PostgresFixture postgres) : IDisposable
{
    private readonly string _pasta = Directory.CreateTempSubdirectory("updates-").FullName;

    public void Dispose() => Directory.Delete(_pasta, recursive: true);

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    [Fact]
    public async Task Feed_de_atualizacao_e_servido_sem_login_e_sem_vazar_outros_arquivos()
    {
        await File.WriteAllTextAsync(Path.Combine(_pasta, "latest.yml"), "version: 1.2.3\n");
        await File.WriteAllTextAsync(Path.Combine(_pasta, "ClezarERP-Setup-1.2.3.exe"), "binario");
        var fora = Path.Combine(Path.GetDirectoryName(_pasta)!, "segredo-fora-da-pasta.txt");
        await File.WriteAllTextAsync(fora, "segredo");
        try
        {
            await using var api = new ApiFactory(postgres.ConnectionStringApp, pastaDeUpdates: _pasta);
            using var http = api.CreateClient();

            var yml = await http.GetAsync(U("/updates/latest.yml"));
            var exe = await http.GetAsync(U("/updates/ClezarERP-Setup-1.2.3.exe"));
            var inexistente = await http.GetAsync(U("/updates/nao-existe.yml"));
            var traversal = await http.GetAsync(U("/updates/..%2Fsegredo-fora-da-pasta.txt"));
            var traversal2 = await http.GetAsync(U("/updates/../segredo-fora-da-pasta.txt"));

            Assert.Equal(HttpStatusCode.OK, yml.StatusCode);
            Assert.Contains("1.2.3", await yml.Content.ReadAsStringAsync(), StringComparison.Ordinal);
            Assert.Equal(HttpStatusCode.OK, exe.StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized, inexistente.StatusCode);
            Assert.NotEqual(HttpStatusCode.OK, traversal.StatusCode);
            Assert.NotEqual(HttpStatusCode.OK, traversal2.StatusCode);
        }
        finally
        {
            File.Delete(fora);
        }
    }

    [Fact]
    public async Task Sem_pasta_configurada_o_feed_nao_existe()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        using var http = api.CreateClient();

        var resposta = await http.GetAsync(U("/updates/latest.yml"));

        Assert.Equal(HttpStatusCode.Unauthorized, resposta.StatusCode);
    }
}
