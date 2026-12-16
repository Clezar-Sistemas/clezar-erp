using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Impressao;

[Collection(PostgresCollection.Nome)]
public sealed class EspelhosDeImpressaoTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private Cenario _cenario = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        _cenario = new Cenario(_api);
        _admin = await _cenario.AdminAsync();
        _ana = await _cenario.UsuarioAsync(_admin, await _cenario.CriarEmpresaAsync(_admin));
        _bia = await _cenario.UsuarioAsync(_admin, await _cenario.CriarEmpresaAsync(_admin));
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static object Espelho(string nome, string tipo = "venda", bool padrao = true, string configuracao = """{"papel":"a4"}""") =>
        new { nome, tipo, padrao, configuracao, versao = (uint?)null };

    [Fact]
    public async Task O_padrao_e_um_so_por_tipo_e_cada_empresa_ve_os_seus()
    {
        await _ana.PostAsJsonAsync(U("/api/impressao/espelhos-de-impressao"), Espelho("A4"));
        await _ana.PostAsJsonAsync(U("/api/impressao/espelhos-de-impressao"), Espelho("Romaneio", "ficha"));
        var criado = await _ana.PostAsJsonAsync(U("/api/impressao/espelhos-de-impressao"), Espelho("Bobina"));

        Assert.Equal(HttpStatusCode.Created, criado.StatusCode);
        var vendas = (await CorpoAsync(await _ana.GetAsync(U("/api/impressao/espelhos-de-impressao?filtro=tipo:venda")))).GetProperty("itens").EnumerateArray()
            .Select(e => (e.GetProperty("nome").GetString(), e.GetProperty("padrao").GetBoolean())).ToList();
        Assert.Equal([("A4", false), ("Bobina", true)], vendas);
        var fichas = (await CorpoAsync(await _ana.GetAsync(U("/api/impressao/espelhos-de-impressao?filtro=tipo:ficha")))).GetProperty("itens");
        Assert.True(fichas[0].GetProperty("padrao").GetBoolean());
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/impressao/espelhos-de-impressao")))).GetProperty("total").GetInt32());
    }

    [Theory]
    [InlineData("nota", """{}""")]
    [InlineData("venda", "isto não é JSON")]
    [InlineData("venda", "[1]")]
    public async Task Recusa_tipo_desconhecido_e_configuracao_que_nao_e_objeto(string tipo, string configuracao)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/impressao/espelhos-de-impressao"), Espelho("X", tipo, false, configuracao));

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }
}
