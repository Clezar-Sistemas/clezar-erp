using System.Net.Http.Json;
using ClezarERP.Api.Controllers;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Hosting;

namespace ClezarERP.Tests.Plataforma;

[Collection(PostgresCollection.Nome)]
public sealed class VersaoDoDesktopTests(PostgresFixture postgres)
{
    private static readonly Uri Rota = new("/api/versao", UriKind.Relative);

    [Fact]
    public async Task Sem_configuracao_nao_exige_versao()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);

        var versao = await api.CreateClient().GetFromJsonAsync<VersaoDoDesktop>(Rota);

        Assert.Equal(new VersaoDoDesktop(null, null), versao);
    }

    [Fact]
    public async Task Informa_a_versao_minima_e_o_link_configurados_sem_login()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        await using var configurada = api.WithWebHostBuilder(b =>
        {
            b.UseSetting("Desktop:VersaoMinima", " 0.2.0 ");
            b.UseSetting("Desktop:LinkDeDownload", "https://exemplo.test/baixar");
        });

        var versao = await configurada.CreateClient().GetFromJsonAsync<VersaoDoDesktop>(Rota);

        Assert.Equal(new VersaoDoDesktop("0.2.0", "https://exemplo.test/baixar"), versao);
    }
}
