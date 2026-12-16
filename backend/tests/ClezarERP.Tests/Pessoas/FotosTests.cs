using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Pessoas;

[Collection(PostgresCollection.Nome)]
public sealed class FotosTests(PostgresFixture postgres) : IAsyncLifetime
{
    private static readonly string Png = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);
    private static readonly string NaoEImagem = Convert.ToBase64String("<svg/>"u8);

    private ApiFactory _api = null!;
    private HttpClient _ana = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        using var admin = await cenario.AdminAsync();
        _ana = await cenario.UsuarioAsync(admin, await cenario.CriarEmpresaAsync(admin));
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static Task<JsonElement> CorpoAsync(HttpResponseMessage r) => r.Content.ReadFromJsonAsync<JsonElement>();

    private static string? FotoDe(JsonElement corpo, string campo = "fotoUrl") => corpo.GetProperty(campo).GetString();

    /// <summary>O arquivo que o endereço aponta, na pasta de imagens dos testes.</summary>
    private string Arquivo(string url) => Path.Combine(_api.PastaDeImagens, new Uri(url).AbsolutePath["/imagens/".Length..]);

    [Fact]
    public async Task Foto_do_cliente_e_gravada_mantida_trocada_e_removida_com_o_arquivo()
    {
        var nome = $"Foto {Guid.NewGuid():N}"[..14];
        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome, foto = Png }));
        var id = criado.GetProperty("id").GetGuid();
        var primeira = FotoDe(criado)!;
        Assert.True(File.Exists(Arquivo(primeira)));

        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/vendas/clientes?busca={nome}"));
        Assert.Equal(primeira, FotoDe(Assert.Single(pagina.GetProperty("itens").EnumerateArray())));

        async Task<JsonElement> AtualizarAsync(JsonElement atual, string? foto)
        {
            var r = await _ana.PutAsJsonAsync(U($"/api/vendas/clientes/{id}"), new { nome, foto, versao = atual.GetProperty("versao").GetUInt32() });
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            return await CorpoAsync(r);
        }

        var mantida = await AtualizarAsync(criado, null);
        Assert.Equal(primeira, FotoDe(mantida));

        var trocada = await AtualizarAsync(mantida, Png);
        var segunda = FotoDe(trocada)!;
        Assert.NotEqual(primeira, segunda);
        Assert.False(File.Exists(Arquivo(primeira)));

        var removida = await AtualizarAsync(trocada, "");
        Assert.Null(FotoDe(removida));
        Assert.False(File.Exists(Arquivo(segunda)));
    }

    [Fact]
    public async Task Foto_de_cliente_que_nao_e_imagem_e_recusada_e_nada_e_gravado()
    {
        var nome = $"Ruim {Guid.NewGuid():N}"[..14];

        var r = await _ana.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome, foto = NaoEImagem });

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.True((await CorpoAsync(r)).GetProperty("errors").TryGetProperty("foto", out _));
        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/vendas/clientes?busca={nome}"));
        Assert.Empty(pagina.GetProperty("itens").EnumerateArray());
    }

    [Fact]
    public async Task Usuario_troca_e_remove_a_propria_foto()
    {
        var primeira = FotoDe(await CorpoAsync(await _ana.PutAsJsonAsync(U("/api/conta/foto"), new { dadosBase64 = Png })), "url")!;
        Assert.Contains("/usuarios/", primeira);
        Assert.True(File.Exists(Arquivo(primeira)));

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U("/api/conta/foto"), new { dadosBase64 = NaoEImagem })).StatusCode);
        Assert.True(File.Exists(Arquivo(primeira)));

        var removida = await CorpoAsync(await _ana.DeleteAsync(U("/api/conta/foto")));
        Assert.Null(FotoDe(removida, "url"));
        Assert.False(File.Exists(Arquivo(primeira)));
    }
}
