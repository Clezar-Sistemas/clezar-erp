using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Catalogo;

[Collection(PostgresCollection.Nome)]
public sealed class CatalogoTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static Guid Id(JsonElement e) => e.GetProperty("id").GetGuid();

    private async Task<Guid> CriarAsync(string caminho, object corpo)
    {
        var r = await _ana.PostAsJsonAsync(U(caminho), corpo);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return Id(await CorpoAsync(r));
    }

    private async Task<JsonElement> DadosAsync(HttpClient c, object selecao)
    {
        var r = await c.PostAsJsonAsync(U("/api/estoque/catalogo/dados"), selecao);
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static List<string> Referencias(JsonElement dados) =>
        [.. dados.GetProperty("secoes").EnumerateArray().SelectMany(s => s.GetProperty("produtos").EnumerateArray()).Select(p => p.GetProperty("referencia").GetString()!)];

    [Fact]
    public async Task Os_dados_vem_por_categoria_e_a_selecao_soma_categorias_e_produtos()
    {
        var feminino = await CriarAsync("/api/estoque/categorias", new { nome = "Feminino" });
        var curto = await CriarAsync("/api/estoque/categorias", new { nome = "Curto", parentId = feminino });
        var marca = await CriarAsync("/api/estoque/marcas", new { nome = "Marca" });
        var grade = await CriarAsync("/api/estoque/grades", new { nome = "Infantil", tamanhos = new[] { new { id = (Guid?)null, nome = "2" }, new { id = (Guid?)null, nome = "4" } } });
        object Produto(string referencia, Guid? categoriaId, int estoque) => new
        {
            referencia,
            nome = "Pijama " + referencia,
            marcaId = marca,
            categoriaId,
            fechado = false,
            gradeId = grade,
            precoVarejo = 50m,
            precoAtacado = 30m,
            estoqueInicial = new[] { new { tamanho = "4", quantidade = estoque } },
        };
        var comFotos = await CriarAsync("/api/estoque/produtos", Produto("C1", curto, 3));
        foreach (byte numero in new byte[] { 1, 2 })
        {
            var foto = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, numero]);
            Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/estoque/produtos/{comFotos}/imagens"), new { dadosBase64 = foto })).StatusCode);
        }

        await CriarAsync("/api/estoque/produtos", Produto("C2", curto, 0));
        var solto = await CriarAsync("/api/estoque/produtos", Produto("S1", null, 1));

        var tudo = await DadosAsync(_ana, new { });
        Assert.Equal(["C1", "C2", "S1"], Referencias(tudo));
        Assert.Equal(2, tudo.GetProperty("secoes").GetArrayLength());
        var primeiro = tudo.GetProperty("secoes")[0].GetProperty("produtos")[0];
        Assert.Equal(["2", "4"], primeiro.GetProperty("tamanhos").EnumerateArray().Select(t => t.GetString()!));
        Assert.Equal(["4"], primeiro.GetProperty("tamanhosComEstoque").EnumerateArray().Select(t => t.GetString()!));

        // A principal vai em imagemUrl; as demais, em outrasFotos.
        Assert.NotNull(primeiro.GetProperty("imagemUrl").GetString());
        Assert.NotEqual(primeiro.GetProperty("imagemUrl").GetString(), Assert.Single(primeiro.GetProperty("outrasFotos").EnumerateArray().ToList()).GetString());
        Assert.True(primeiro.GetProperty("cadastradoEm").GetDateTime() > DateTime.UtcNow.AddMinutes(-5));

        // A categoria de cima traz as de baixo.
        Assert.Equal(["C1", "C2"], Referencias(await DadosAsync(_ana, new { categoriaIds = new[] { feminino } })));
        Assert.Equal(["C1", "C2", "S1"], Referencias(await DadosAsync(_ana, new { categoriaIds = new[] { feminino }, produtoIds = new[] { solto } })));
        Assert.Equal(["C1", "S1"], Referencias(await DadosAsync(_ana, new { somenteComEstoque = true })));

        Assert.Empty(Referencias(await DadosAsync(_bia, new { produtoIds = new[] { solto } })));
    }

    [Fact]
    public async Task O_modelo_guarda_o_desenho_e_devolve_os_enderecos_das_imagens()
    {
        var png = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1]);
        var imagem = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/estoque/modelos-de-catalogo/imagens"), new { dadosBase64 = png }));
        var chave = imagem.GetProperty("chave").GetString()!;
        var documento = new { paginas = new[] { new { elementos = new[] { new { imagemChave = chave }, new { imagemChave = "outra-empresa/x.png" } } } } };

        var id = await CriarAsync("/api/estoque/modelos-de-catalogo", new { nome = "Varejo", documento });

        var modelo = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/modelos-de-catalogo/{id}")));
        Assert.Equal(chave, modelo.GetProperty("documento").GetProperty("paginas")[0].GetProperty("elementos")[0].GetProperty("imagemChave").GetString());
        var imagens = modelo.GetProperty("imagens").EnumerateObject().ToList();
        Assert.Equal(chave, Assert.Single(imagens).Name);
        var arquivos = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/modelos-de-catalogo/{id}/imagens")));
        var arquivo = Assert.Single(arquivos.GetProperty("imagens").EnumerateObject().ToList());
        Assert.Equal((chave, png), (arquivo.Name, arquivo.Value.GetString()));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/estoque/modelos-de-catalogo/{id}/imagens"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/estoque/modelos-de-catalogo/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/estoque/modelos-de-catalogo"), new { nome = "Ruim", documento = 3 })).StatusCode);
    }
}
