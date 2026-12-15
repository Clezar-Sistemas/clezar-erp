using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Identidade;

/// <summary>Atalhos de teclado trocados pelo usuário: ficam no servidor, separados por sistema e por usuário.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class AtalhosDoUsuarioTests(PostgresFixture postgres) : IAsyncLifetime
{
    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private ApiFactory _api = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        var admin = await cenario.AdminAsync();
        var empresa = await cenario.CriarEmpresaAsync(admin);
        _ana = await cenario.UsuarioAsync(admin, empresa);
        _bia = await cenario.UsuarioAsync(admin, empresa);
    }

    public async Task DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task Sem_nada_salvo_devolve_vazio_e_o_que_se_salva_volta_separado_por_sistema()
    {
        var vazio = await (await _ana.GetAsync(U("/api/conta/atalhos"))).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(vazio.GetProperty("mac").EnumerateObject());
        Assert.Empty(vazio.GetProperty("windows").EnumerateObject());

        var salvar = await _ana.PutAsJsonAsync(U("/api/conta/atalhos"), new { mac = new Dictionary<string, string> { ["salvar"] = "mod+shift+s" }, windows = new Dictionary<string, string> { ["salvar"] = "mod+s", ["voltar"] = "alt+arrowleft" } });
        Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);

        var lido = await (await _ana.GetAsync(U("/api/conta/atalhos"))).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("mod+shift+s", lido.GetProperty("mac").GetProperty("salvar").GetString());
        Assert.Equal("alt+arrowleft", lido.GetProperty("windows").GetProperty("voltar").GetString());
        Assert.False(lido.GetProperty("mac").TryGetProperty("voltar", out _));
    }

    [Fact]
    public async Task Salvar_de_novo_troca_tudo_e_um_usuario_nao_enxerga_o_do_outro()
    {
        await _ana.PutAsJsonAsync(U("/api/conta/atalhos"), new { mac = new Dictionary<string, string> { ["salvar"] = "mod+s" }, windows = new Dictionary<string, string>() });
        await _ana.PutAsJsonAsync(U("/api/conta/atalhos"), new { mac = new Dictionary<string, string>(), windows = new Dictionary<string, string> { ["novo"] = "mais" } });

        var dela = await (await _ana.GetAsync(U("/api/conta/atalhos"))).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(dela.GetProperty("mac").EnumerateObject());
        Assert.Equal("mais", dela.GetProperty("windows").GetProperty("novo").GetString());

        var dele = await (await _bia.GetAsync(U("/api/conta/atalhos"))).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(dele.GetProperty("windows").EnumerateObject());
    }

    [Theory]
    [InlineData("Salvar", "mod+s")]
    [InlineData("salvar", "MOD+S")]
    [InlineData("salvar", "mod+")]
    [InlineData("salvar", "<script>")]
    [InlineData("", "mod+s")]
    public async Task Atalho_fora_do_formato_e_recusado(string acao, string combinacao)
    {
        var resposta = await _ana.PutAsJsonAsync(U("/api/conta/atalhos"), new { mac = new Dictionary<string, string> { [acao] = combinacao }, windows = new Dictionary<string, string>() });
        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
    }
}
