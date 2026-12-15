using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class ImagensDoProdutoTests(PostgresFixture postgres) : IAsyncLifetime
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
        var empresaA = await _cenario.CriarEmpresaAsync(_admin);
        var empresaB = await _cenario.CriarEmpresaAsync(_admin);
        _ana = await _cenario.UsuarioAsync(_admin, empresaA);
        _bia = await _cenario.UsuarioAsync(_admin, empresaB);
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

    /// <summary>Um arquivo mínimo que começa como PNG, JPEG ou WebP, com um byte de marca para distinguir uma foto da outra.</summary>
    private static string Foto(string tipo = "png", byte marca = 1)
    {
        byte[] cabecalho = tipo switch
        {
            "png" => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A],
            "jpg" => [0xFF, 0xD8, 0xFF, 0xE0],
            _ => [(byte)'R', (byte)'I', (byte)'F', (byte)'F', 0, 0, 0, 0, (byte)'W', (byte)'E', (byte)'B', (byte)'P'],
        };
        return Convert.ToBase64String([.. cabecalho, marca, marca, marca]);
    }

    private async Task<JsonElement> ProdutoAsync(HttpClient c, string referencia = "R1")
    {
        var marca = Id(await CorpoAsync(await c.PostAsJsonAsync(U("/api/estoque/marcas"), new { nome = "Marca " + referencia })));
        var grade = Id(await CorpoAsync(await c.PostAsJsonAsync(U("/api/estoque/grades"), new { nome = "Adulto " + referencia, tamanhos = new[] { new { id = (Guid?)null, nome = "P" } } })));
        var r = await c.PostAsJsonAsync(U("/api/estoque/produtos"), new { referencia, nome = "Pijama", marcaId = marca, fechado = false, gradeId = grade, precoVarejo = 1m, precoAtacado = 1m });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static Task<HttpResponseMessage> EnviarAsync(HttpClient c, JsonElement produto, string dados) => c.PostAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens"), new { dadosBase64 = dados });

    private static List<JsonElement> Imagens(JsonElement produto) => [.. produto.GetProperty("imagens").EnumerateArray()];

    [Fact]
    public async Task A_primeira_foto_vira_a_principal_e_o_arquivo_e_servido_pela_url()
    {
        var produto = await ProdutoAsync(_ana);
        Assert.Empty(Imagens(produto));

        var r = await EnviarAsync(_ana, produto, Foto("jpg"));

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var imagens = Imagens(await CorpoAsync(r));
        Assert.Single(imagens);
        Assert.True(imagens[0].GetProperty("principal").GetBoolean());
        var url = imagens[0].GetProperty("url").GetString()!;
        Assert.EndsWith(".jpg", url, StringComparison.Ordinal);
        var arquivo = await _ana.GetAsync(new Uri(url));
        Assert.Equal(HttpStatusCode.OK, arquivo.StatusCode);
        Assert.Equal(Convert.FromBase64String(Foto("jpg")), await arquivo.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task O_banco_guarda_so_a_chave_com_o_prefixo_da_empresa_e_o_tipo_vem_do_conteudo()
    {
        var produto = await ProdutoAsync(_ana);

        var imagens = Imagens(await CorpoAsync(await EnviarAsync(_ana, produto, Foto("webp"))));

        var url = imagens[0].GetProperty("url").GetString()!;
        Assert.EndsWith(".webp", url, StringComparison.Ordinal);
        // /imagens/{empresaId}/{arquivo}: o prefixo isola uma empresa da outra no armazenamento.
        var partes = new Uri(url).AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal("imagens", partes[0]);
        Assert.True(Guid.TryParse(partes[1], out _));
    }

    [Fact]
    public async Task Aceita_ate_dez_fotos_e_recusa_a_decima_primeira()
    {
        var produto = await ProdutoAsync(_ana);
        for (byte i = 1; i <= 10; i++)
        {
            Assert.Equal(HttpStatusCode.OK, (await EnviarAsync(_ana, produto, Foto(marca: i))).StatusCode);
        }

        var excedente = await EnviarAsync(_ana, produto, Foto(marca: 11));

        Assert.Equal(HttpStatusCode.BadRequest, excedente.StatusCode);
        Assert.True((await CorpoAsync(excedente)).GetProperty("errors").TryGetProperty("imagens", out _));
        var lido = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal(10, Imagens(lido).Count);
    }

    [Fact]
    public async Task Recusa_o_que_nao_e_foto_base64_quebrado_vazio_e_arquivo_grande_demais()
    {
        var produto = await ProdutoAsync(_ana);

        Assert.Equal(HttpStatusCode.BadRequest, (await EnviarAsync(_ana, produto, Convert.ToBase64String("isto não é uma foto"u8.ToArray()))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await EnviarAsync(_ana, produto, "%%%não-é-base64")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await EnviarAsync(_ana, produto, "")).StatusCode);
        var grande = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. new byte[(3 * 1024 * 1024) + 1]]);
        Assert.Equal(HttpStatusCode.BadRequest, (await EnviarAsync(_ana, produto, grande)).StatusCode);

        var lido = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Empty(Imagens(lido));
    }

    [Fact]
    public async Task Tornar_principal_poe_a_escolhida_na_frente_e_mantem_a_ordem_das_outras()
    {
        var produto = await ProdutoAsync(_ana);
        await EnviarAsync(_ana, produto, Foto(marca: 1));
        await EnviarAsync(_ana, produto, Foto(marca: 2));
        var tres = Imagens(await CorpoAsync(await EnviarAsync(_ana, produto, Foto(marca: 3))));
        var ids = tres.Select(Id).ToList();

        var r = await _ana.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens/{ids[2]}/principal"), null);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var depois = Imagens(await CorpoAsync(r));
        Assert.Equal([ids[2], ids[0], ids[1]], depois.Select(Id));
        Assert.Equal([true, false, false], depois.Select(i => i.GetProperty("principal").GetBoolean()));
    }

    [Fact]
    public async Task Reordenar_poe_as_fotos_na_ordem_pedida_e_recusa_lista_que_nao_e_a_do_produto()
    {
        var produto = await ProdutoAsync(_ana);
        await EnviarAsync(_ana, produto, Foto(marca: 1));
        await EnviarAsync(_ana, produto, Foto(marca: 2));
        var ids = Imagens(await CorpoAsync(await EnviarAsync(_ana, produto, Foto(marca: 3)))).Select(Id).ToList();
        var url = U($"/api/estoque/produtos/{Id(produto)}/imagens/ordem");

        var r = await _ana.PutAsJsonAsync(url, new { imagemIds = new[] { ids[0], ids[2], ids[1] } });

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal([ids[0], ids[2], ids[1]], Imagens(await CorpoAsync(r)).Select(Id));
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.PutAsJsonAsync(url, new { imagemIds = new[] { ids[0], ids[1] } })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.PutAsJsonAsync(url, new { imagemIds = new[] { ids[0], ids[1], ids[1] } })).StatusCode);
        var lido = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal([ids[0], ids[2], ids[1]], Imagens(lido).Select(Id));
    }

    [Fact]
    public async Task Remover_apaga_o_arquivo_e_se_era_a_principal_a_proxima_assume()
    {
        var produto = await ProdutoAsync(_ana);
        await EnviarAsync(_ana, produto, Foto(marca: 1));
        var duas = Imagens(await CorpoAsync(await EnviarAsync(_ana, produto, Foto(marca: 2))));
        var urlDaPrincipal = duas[0].GetProperty("url").GetString()!;

        var r = await _ana.DeleteAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens/{Id(duas[0])}"));

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var depois = Imagens(await CorpoAsync(r));
        Assert.Single(depois);
        Assert.Equal(Id(duas[1]), Id(depois[0]));
        Assert.True(depois[0].GetProperty("principal").GetBoolean());
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.GetAsync(new Uri(urlDaPrincipal))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.DeleteAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens/{Id(duas[0])}"))).StatusCode);
    }

    [Fact]
    public async Task A_lista_de_produtos_traz_a_url_da_foto_principal()
    {
        var com = await ProdutoAsync(_ana, "A-1");
        await ProdutoAsync(_ana, "B-2");
        var imagens = Imagens(await CorpoAsync(await EnviarAsync(_ana, com, Foto())));

        var lista = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos"));

        var itens = lista.GetProperty("itens").EnumerateArray().ToList();
        Assert.Equal(imagens[0].GetProperty("url").GetString(), itens[0].GetProperty("imagemUrl").GetString());
        Assert.Equal(JsonValueKind.Null, itens[1].GetProperty("imagemUrl").ValueKind);
    }

    [Fact]
    public async Task Outra_empresa_nao_mexe_nas_fotos_de_um_produto_que_nao_e_dela()
    {
        var produto = await ProdutoAsync(_ana);
        var imagens = Imagens(await CorpoAsync(await EnviarAsync(_ana, produto, Foto())));

        Assert.Equal(HttpStatusCode.NotFound, (await EnviarAsync(_bia, produto, Foto(marca: 9))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.DeleteAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens/{Id(imagens[0])}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/imagens/{Id(imagens[0])}/principal"), null)).StatusCode);
    }
}
