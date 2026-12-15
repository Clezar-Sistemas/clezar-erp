using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Pessoas;

/// <summary>A comissão padrão do revendedor: grava, devolve na ficha de cadastro e no resumo, e recusa o que passa de 0 a 100%.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ComissaoPadraoDoRevendedorTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _ana = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    [Fact]
    public async Task Grava_devolve_no_cadastro_e_no_resumo_e_permite_limpar()
    {
        var criado = await _ana.PostAsJsonAsync(U("/api/fichas/revendedores"), new { nome = "Revendedora Com Padrão", comissaoPadrao = 12.5 });
        Assert.Equal(HttpStatusCode.Created, criado.StatusCode);
        var corpo = await criado.Content.ReadFromJsonAsync<JsonElement>();
        var id = corpo.GetProperty("id").GetString();
        Assert.Equal(12.5m, corpo.GetProperty("comissaoPadrao").GetDecimal());

        var lista = await _ana.GetFromJsonAsync<JsonElement>(U("/api/fichas/revendedores?busca=Padr%C3%A3o"));
        Assert.Equal(12.5m, lista.GetProperty("itens")[0].GetProperty("comissaoPadrao").GetDecimal());

        var versao = corpo.GetProperty("versao").GetUInt32();
        var limpo = await _ana.PutAsJsonAsync(U($"/api/fichas/revendedores/{id}"), new { nome = "Revendedora Com Padrão", versao });
        Assert.Equal(HttpStatusCode.OK, limpo.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await limpo.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("comissaoPadrao").ValueKind);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(100.5)]
    [InlineData(10.123)]
    public async Task Recusa_comissao_fora_de_0_a_100_ou_com_mais_de_duas_casas(double comissao)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/fichas/revendedores"), new { nome = "Revendedora Inválida", comissaoPadrao = comissao });
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }
}
