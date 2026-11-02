using System.Net;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Plataforma;

[Collection(PostgresCollection.Nome)]
public class HealthTests(PostgresFixture postgres)
{
    [Fact]
    public async Task Health_responde_200_sem_autenticacao()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);

        var response = await api.CreateClient().GetAsync(new Uri("/health", UriKind.Relative));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
