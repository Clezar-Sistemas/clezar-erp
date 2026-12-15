using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Infra.Services.Financeiro;
using ClezarERP.Tests.Infra;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Plataforma;

/// <summary>Hub de integrações e jobs da Administração: só o administrador, segredos nunca voltam e a lista de bancos vem do JSON do servidor.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class IntegracoesEJobsTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private Cenario _cenario = null!;
    private HttpClient _admin = null!;
    private HttpClient _usuario = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        _cenario = new Cenario(_api);
        _admin = await _cenario.AdminAsync();
        _usuario = await _cenario.UsuarioAsync(_admin, await _cenario.CriarEmpresaAsync(_admin));
    }

    public async Task DisposeAsync()
    {
        _usuario.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static readonly object CamposDoR2 = new
    {
        serviceUrl = "https://conta.r2.cloudflarestorage.com",
        bucket = "fotos",
        urlPublica = "https://fotos.exemplo.com",
        accessKeyId = "AKIA-TESTE",
        secretAccessKey = "segredo-do-teste",
    };

    [Fact]
    public async Task So_o_administrador_acessa_integracoes_e_jobs()
    {
        foreach (var caminho in new[] { "/api/administracao/integracoes", "/api/administracao/jobs", "/api/administracao/jobs/execucoes" })
        {
            Assert.Equal(HttpStatusCode.Forbidden, (await _usuario.GetAsync(U(caminho))).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await _admin.GetAsync(U(caminho))).StatusCode);
        }
    }

    [Fact]
    public async Task Catalogo_traz_cloudflare_e_mercado_livre()
    {
        var lista = await _admin.GetFromJsonAsync<JsonElement>(U("/api/administracao/integracoes"));
        var chaves = lista.EnumerateArray().Select(i => i.GetProperty("id").GetString()).ToList();

        Assert.Contains("cloudflare-r2", chaves);
        Assert.Contains("mercado-livre", chaves);
    }

    [Fact]
    public async Task Segredo_salvo_nunca_volta_e_em_branco_mantem_o_valor()
    {
        var salvar = await _admin.PutAsJsonAsync(U("/api/administracao/integracoes/mercado-livre"), new { ativo = true, valores = new { clientId = "app-1", clientSecret = "super-secreto" } });
        salvar.EnsureSuccessStatusCode();
        var corpo = await salvar.Content.ReadAsStringAsync();
        Assert.DoesNotContain("super-secreto", corpo, StringComparison.Ordinal);

        var integracao = JsonElement.Parse(corpo);
        var secreto = integracao.GetProperty("campos").EnumerateArray().Single(c => c.GetProperty("chave").GetString() == "clientSecret");
        Assert.True(secreto.GetProperty("preenchido").GetBoolean());
        Assert.Equal(JsonValueKind.Null, secreto.GetProperty("valor").ValueKind);
        Assert.True(integracao.GetProperty("configurada").GetBoolean());

        // Segredo em branco: continua configurada, e o ativo pode ser mudado sem digitar o segredo de novo.
        var versao = integracao.GetProperty("versao").GetUInt32();
        var de_novo = await _admin.PutAsJsonAsync(U("/api/administracao/integracoes/mercado-livre"), new { ativo = false, valores = new { clientId = "app-2", clientSecret = "" }, versao });
        de_novo.EnsureSuccessStatusCode();
        var depois = await de_novo.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(depois.GetProperty("ativo").GetBoolean());
        Assert.True(depois.GetProperty("configurada").GetBoolean());
    }

    [Fact]
    public async Task Ativar_exige_os_campos_obrigatorios_e_integracao_desconhecida_nao_existe()
    {
        var incompleta = await _admin.PutAsJsonAsync(U("/api/administracao/integracoes/cloudflare-r2"), new { ativo = true, valores = new { bucket = "fotos" } });
        Assert.Equal(HttpStatusCode.BadRequest, incompleta.StatusCode);
        Assert.Contains("valores.serviceUrl", await incompleta.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        Assert.Equal(HttpStatusCode.NotFound, (await _admin.GetAsync(U("/api/administracao/integracoes/nao-existe"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _admin.PutAsJsonAsync(U("/api/administracao/integracoes/nao-existe"), new { ativo = false, valores = new { } })).StatusCode);
    }

    [Fact]
    public async Task Cloudflare_ativo_passa_a_ser_o_armazenamento_das_imagens()
    {
        // Só fora do desenvolvimento o R2 cadastrado vale (ADR 0008).
        using var api = new ApiFactory(postgres.ConnectionStringApp, ambiente: "Production");
        using var admin = await new Cenario(api).AdminAsync();
        var armazenamento = api.Services.GetRequiredService<IArmazenamentoDeImagens>();
        Assert.Equal("", armazenamento.UrlDe("e/a.jpg"));

        (await admin.PutAsJsonAsync(U("/api/administracao/integracoes/cloudflare-r2"), new { ativo = true, valores = CamposDoR2 })).EnsureSuccessStatusCode();
        Assert.Equal("https://fotos.exemplo.com/e/a.jpg", armazenamento.UrlDe("e/a.jpg"));

        var atual = await admin.GetFromJsonAsync<JsonElement>(U("/api/administracao/integracoes/cloudflare-r2"));
        (await admin.PutAsJsonAsync(U("/api/administracao/integracoes/cloudflare-r2"), new { ativo = false, valores = new { }, versao = atual.GetProperty("versao").GetUInt32() })).EnsureSuccessStatusCode();
        Assert.Equal("", armazenamento.UrlDe("e/a.jpg"));
    }

    [Fact]
    public async Task Job_de_bancos_grava_o_json_e_a_busca_passa_a_usar_a_lista_nova()
    {
        using var api = ApiComBancosDaApi("""[{"ispb":"00000000","name":"BCO TESTE","code":1,"fullName":"Banco Teste S.A."},{"ispb":"1","name":"SEM CODIGO","code":null,"fullName":"Sem código"}]""");
        using var admin = await new Cenario(api).AdminAsync();
        using var usuario = await new Cenario(api).UsuarioAsync(admin, await new Cenario(api).CriarEmpresaAsync(admin));

        var execucao = await admin.PostAsync(U("/api/administracao/jobs/bancos/executar"), null);
        execucao.EnsureSuccessStatusCode();
        var resultado = await execucao.Content.ReadFromJsonAsync<JsonElement>();
        // Com uma lista curta demais, o job falha e mantém a lista atual.
        Assert.False(resultado.GetProperty("sucesso").GetBoolean());
        Assert.False(File.Exists(Path.Combine(api.PastaDeDados, "bancos.json")));

        var historico = await admin.GetFromJsonAsync<JsonElement>(U("/api/administracao/jobs/execucoes?chave=bancos"));
        // O histórico é do banco (compartilhado entre testes): a execução mais recente é a desta.
        Assert.False(historico[0].GetProperty("sucesso").GetBoolean());
        Assert.Equal("admin-bootstrap", historico[0].GetProperty("disparadoPor").GetString());
    }

    [Fact]
    public async Task Job_de_bancos_com_lista_valida_atualiza_o_json_e_a_busca()
    {
        var bancos = string.Join(',', Enumerable.Range(1, 150).Select(i => $$"""{"ispb":"{{i:00000000}}","name":"B{{i}}","code":{{i}},"fullName":"Banco Número {{i}} S.A."}"""));
        using var api = ApiComBancosDaApi($"[{bancos}]");
        using var admin = await new Cenario(api).AdminAsync();
        using var usuario = await new Cenario(api).UsuarioAsync(admin, await new Cenario(api).CriarEmpresaAsync(admin));

        var antes = await usuario.GetFromJsonAsync<JsonElement>(U("/api/financeiro/bancos?busca=Número 150"));
        Assert.Equal(0, antes.GetProperty("total").GetInt32());

        var resultado = await (await admin.PostAsync(U("/api/administracao/jobs/bancos/executar"), null)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(resultado.GetProperty("sucesso").GetBoolean(), resultado.GetProperty("mensagem").GetString());
        Assert.True(File.Exists(Path.Combine(api.PastaDeDados, "bancos.json")));

        var depois = await usuario.GetFromJsonAsync<JsonElement>(U("/api/financeiro/bancos?busca=Número 150"));
        Assert.Equal(1, depois.GetProperty("total").GetInt32());
        Assert.Equal("150", depois.GetProperty("itens")[0].GetProperty("codigo").GetString());
        // O mesmo banco tem sempre o mesmo id.
        Assert.Equal(ListaDeBancosEmJson.IdDoBanco("150"), depois.GetProperty("itens")[0].GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Job_desconhecido_e_404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _admin.PostAsync(U("/api/administracao/jobs/nao-existe/executar"), null)).StatusCode);
    }

    /// <summary>A API de teste, com a BrasilAPI trocada por uma resposta fixa (nenhum teste vai à internet).</summary>
    private ApiFactory ApiComBancosDaApi(string json) =>
        new(postgres.ConnectionStringApp, servicos: s => s.AddHttpClient(JobDeBancos.NomeDoCliente).ConfigurePrimaryHttpMessageHandler(() => new RespostaFixa(json)));

    private sealed class RespostaFixa(string json) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
    }
}
