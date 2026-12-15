using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class SelosTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static readonly string Png = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3]);

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static Guid Id(JsonElement e) => e.GetProperty("id").GetGuid();

    private static async Task<JsonElement> SeloAsync(HttpClient c, string nome)
    {
        var r = await c.PostAsJsonAsync(U("/api/estoque/selos"), new { nome });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static async Task<object> PedidoDeProdutoAsync(HttpClient c, Guid[]? seloIds)
    {
        var marca = Id(await CorpoAsync(await c.PostAsJsonAsync(U("/api/estoque/marcas"), new { nome = "Marca" })));
        var grade = Id(await CorpoAsync(await c.PostAsJsonAsync(U("/api/estoque/grades"), new { nome = "Infantil", tamanhos = new[] { new { id = (Guid?)null, nome = "2" } } })));
        return new { referencia = "R1", nome = "Pijama", marcaId = marca, fechado = false, gradeId = grade, precoVarejo = 1m, precoAtacado = 1m, seloIds };
    }

    private static List<string> Selos(JsonElement produto) => [.. produto.GetProperty("selos").EnumerateArray().Select(s => s.GetProperty("nome").GetString()!)];

    [Fact]
    public async Task A_imagem_do_selo_entra_aparece_na_lista_e_sai()
    {
        var selo = await SeloAsync(_ana, "Brilha no escuro");

        var com = await _ana.PutAsJsonAsync(U($"/api/estoque/selos/{Id(selo)}/imagem"), new { dadosBase64 = Png });
        Assert.Equal(HttpStatusCode.OK, com.StatusCode);
        var url = (await CorpoAsync(com)).GetProperty("imagemUrl").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await _ana.GetAsync(new Uri(url))).StatusCode);

        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/selos")));
        Assert.Equal(url, lista.GetProperty("itens")[0].GetProperty("imagemUrl").GetString());

        var sem = await CorpoAsync(await _ana.DeleteAsync(U($"/api/estoque/selos/{Id(selo)}/imagem")));
        Assert.Equal(JsonValueKind.Null, sem.GetProperty("imagemUrl").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.GetAsync(new Uri(url))).StatusCode);
    }

    [Fact]
    public async Task Recusa_arquivo_que_nao_e_imagem_e_selo_de_outra_empresa()
    {
        var selo = await SeloAsync(_ana, "Novidade");

        var ruim = await _ana.PutAsJsonAsync(U($"/api/estoque/selos/{Id(selo)}/imagem"), new { dadosBase64 = Convert.ToBase64String([1, 2, 3]) });
        Assert.Equal(HttpStatusCode.BadRequest, ruim.StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PutAsJsonAsync(U($"/api/estoque/selos/{Id(selo)}/imagem"), new { dadosBase64 = Png })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _bia.PostAsJsonAsync(U("/api/estoque/produtos"), await PedidoDeProdutoAsync(_bia, [Id(selo)]))).StatusCode);
    }

    [Fact]
    public async Task O_produto_guarda_os_selos_e_trocar_so_eles_muda_a_versao()
    {
        var brilha = Id(await SeloAsync(_ana, "Brilha no escuro"));
        var novo = Id(await SeloAsync(_ana, "Novidade"));
        var pedido = JsonSerializer.SerializeToNode(await PedidoDeProdutoAsync(_ana, [brilha]))!.AsObject();

        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), pedido));
        Assert.Equal(["Brilha no escuro"], Selos(criado));

        pedido["versao"] = criado.GetProperty("versao").GetUInt32();
        pedido["seloIds"] = JsonSerializer.SerializeToNode(new[] { brilha, novo });
        var trocado = await CorpoAsync(await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(criado)}"), pedido));
        Assert.Equal(["Brilha no escuro", "Novidade"], Selos(trocado));
        Assert.NotEqual(criado.GetProperty("versao").GetUInt32(), trocado.GetProperty("versao").GetUInt32());

        // Sem o campo, os selos ficam como estão.
        pedido["versao"] = trocado.GetProperty("versao").GetUInt32();
        pedido.Remove("seloIds");
        Assert.Equal(2, Selos(await CorpoAsync(await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(criado)}"), pedido))).Count);
    }

    [Fact]
    public async Task A_empresa_guarda_os_contatos_limpos()
    {
        var r = await _admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Ronca", whatsapp = "(48) 99960-5706", instagram = "@roncafuca", endereco = " Rua A, 1 " });

        var empresa = await CorpoAsync(r);
        Assert.Equal("48999605706", empresa.GetProperty("whatsapp").GetString());
        Assert.Equal("roncafuca", empresa.GetProperty("instagram").GetString());
        Assert.Equal("Rua A, 1", empresa.GetProperty("endereco").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await _admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Outra", whatsapp = "123" })).StatusCode);
    }
}
