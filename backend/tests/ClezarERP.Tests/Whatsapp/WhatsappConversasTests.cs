using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Api.Infraestrutura.Whatsapp;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Tests.Infra;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Whatsapp;

/// <summary>A caixa de entrada (ADR 0019): o que o worker conta vira conversa, a resposta vai para a fila e o contato liga a um cliente.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class WhatsappConversasTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string Segredo = "segredo-de-teste-do-worker";

    // O menor PNG que passa pela leitura dos primeiros bytes.
    private static readonly string Png = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]);

    private readonly GatewayFalso _gateway = new();
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;
    private HttpClient _worker = null!;
    private Guid _empresaAna;
    private Guid _numero;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp, servicos: s =>
        {
            s.AddSingleton<IGatewayDoWhatsapp>(_gateway);
            s.Configure<WhatsappWorkerOptions>(o =>
            {
                o.Url = "http://worker.invalido";
                o.Segredo = Segredo;
            });
        });
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _empresaAna = await cenario.CriarEmpresaAsync(_admin);
        _ana = await cenario.UsuarioAsync(_admin, _empresaAna);
        _bia = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
        _worker = _api.CreateClient();
        _worker.DefaultRequestHeaders.Add(WhatsappWorkerOptions.CabecalhoDoSegredo, Segredo);

        var criado = await _ana.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido = "Vendas" });
        _numero = (await CorpoAsync(criado)).GetProperty("id").GetGuid();
        await _worker.PostAsJsonAsync(U("/api/interno/whatsapp/eventos"), new { empresaId = _empresaAna, numeroId = _numero, tipo = "pronto", dados = "5511988887777" });
    }

    public async Task DisposeAsync()
    {
        _worker.Dispose();
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private Task<HttpResponseMessage> ChegaAsync(string id, string texto = "Oi", string telefone = "551199998888", bool deMim = false, string tipo = "texto", string? foto = null, string? perfil = null) =>
        _worker.PostAsJsonAsync(U("/api/interno/whatsapp/mensagens"), new
        {
            empresaId = _empresaAna,
            numeroId = _numero,
            idNoWhatsapp = id,
            telefone,
            nome = deMim ? null : "Maria",
            deMim,
            tipo,
            texto,
            fotoBase64 = foto,
            fotoDoPerfilBase64 = perfil,
            em = DateTimeOffset.UtcNow,
        });

    private async Task<JsonElement> ConversasAsync(HttpClient? quem = null) => await CorpoAsync(await (quem ?? _ana).GetAsync(U("/api/whatsapp/conversas")));

    private async Task<Guid> ConversaAsync() => (await ConversasAsync())[0].GetProperty("id").GetGuid();

    private async Task<List<JsonElement>> BaloesAsync(Guid conversa) =>
        [.. (await CorpoAsync(await _ana.GetAsync(U($"/api/whatsapp/conversas/{conversa}/mensagens")))).EnumerateArray()];

    [Theory]
    [InlineData("551199998888", "5511999998888")] // celular sem o nono dígito
    [InlineData("5511999998888", "5511999998888")]
    [InlineData("551133334444", "551133334444")] // fixo fica como está
    [InlineData("14155551234", "14155551234")]
    public void O_telefone_da_conversa_ganha_o_nono_digito(string entrada, string esperado) =>
        Assert.Equal(esperado, TelefoneDeWhatsapp.Canonico(entrada));

    [Fact]
    public async Task Mensagem_recebida_cria_a_conversa_conta_as_nao_lidas_e_nao_repete()
    {
        Assert.Equal(HttpStatusCode.NoContent, (await ChegaAsync("a", "Oi")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ChegaAsync("a", "Oi")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ChegaAsync("b", "Tem tamanho G?")).StatusCode);

        var conversa = Assert.Single((await ConversasAsync()).EnumerateArray().ToList());
        Assert.Equal("5511999998888", conversa.GetProperty("telefone").GetString());
        Assert.Equal("Maria", conversa.GetProperty("nome").GetString());
        Assert.Equal("Tem tamanho G?", conversa.GetProperty("previa").GetString());
        Assert.Equal(2, conversa.GetProperty("naoLidas").GetInt32());
        Assert.Equal(2, (await BaloesAsync(conversa.GetProperty("id").GetGuid())).Count);

        var lida = await CorpoAsync(await _ana.PostAsync(U($"/api/whatsapp/conversas/{conversa.GetProperty("id").GetGuid()}/lida"), null));
        Assert.Equal(0, lida.GetProperty("naoLidas").GetInt32());
    }

    [Fact]
    public async Task Resposta_pelo_celular_zera_as_nao_lidas()
    {
        await ChegaAsync("a");
        await ChegaAsync("b", "Já respondi", deMim: true);

        var conversa = (await ConversasAsync())[0];
        Assert.Equal(0, conversa.GetProperty("naoLidas").GetInt32());
        Assert.Equal("Maria", conversa.GetProperty("nome").GetString());
    }

    [Fact]
    public async Task Foto_recebida_fica_no_armazenamento_da_empresa()
    {
        await ChegaAsync("a", "", tipo: "foto", foto: Png);

        var balao = Assert.Single(await BaloesAsync(await ConversaAsync()));
        Assert.Equal("Foto", balao.GetProperty("tipo").GetString());
        Assert.Contains($"/{_empresaAna}/", balao.GetProperty("fotoUrl").GetString(), StringComparison.Ordinal);
        Assert.Equal("Foto", (await ConversasAsync())[0].GetProperty("previa").GetString());
    }

    [Fact]
    public async Task Foto_de_perfil_fica_na_conversa_e_so_troca_quando_muda()
    {
        async Task<string?> FotoAsync() => (await ConversasAsync())[0].GetProperty("fotoDoPerfilUrl").GetString();

        await ChegaAsync("a");
        Assert.Null(await FotoAsync());

        await ChegaAsync("b", perfil: Png);
        var primeira = await FotoAsync();
        Assert.Contains($"/{_empresaAna}/", primeira, StringComparison.Ordinal);

        // A mesma foto, ou uma mensagem sem foto, não muda nada.
        await ChegaAsync("c", perfil: Png);
        await ChegaAsync("d");
        Assert.Equal(primeira, await FotoAsync());

        var outra = Convert.ToBase64String([0xFF, 0xD8, 0xFF, 1, 2, 3]);
        await ChegaAsync("e", perfil: outra);
        Assert.NotEqual(primeira, await FotoAsync());
    }

    [Fact]
    public async Task Resposta_vai_para_a_fila_do_numero_e_aparece_na_conversa()
    {
        await ChegaAsync("a");
        var conversa = await ConversaAsync();

        var resposta = await _ana.PostAsJsonAsync(U($"/api/whatsapp/conversas/{conversa}/mensagens"), new { texto = "Temos sim", fotoBase64 = Png });

        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        var enviada = Assert.Single(_gateway.Enviadas);
        Assert.Equal("5511999998888", enviada.Destino);
        Assert.Single(enviada.Fotos);
        var balao = (await BaloesAsync(conversa))[^1];
        Assert.Equal("Enviando", balao.GetProperty("status").GetString());
        Assert.Equal("Temos sim", balao.GetProperty("texto").GetString());
    }

    [Fact]
    public async Task Resposta_vazia_ou_para_numero_de_fora_e_recusada()
    {
        await ChegaAsync("a", telefone: "14155551234");
        var conversa = await ConversaAsync();

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/whatsapp/conversas/{conversa}/mensagens"), new { texto = "Hi" })).StatusCode);
        Assert.Empty(_gateway.Enviadas);
    }

    [Fact]
    public async Task O_contato_e_ligado_ao_cliente_pelo_telefone_ou_a_mao()
    {
        var porTelefone = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome = "Maria da Silva", telefone = "(11) 99999-8888" }));
        await ChegaAsync("a");

        var conversa = (await ConversasAsync())[0];
        Assert.Equal(porTelefone.GetProperty("id").GetGuid(), conversa.GetProperty("clienteId").GetGuid());
        Assert.Equal("Maria da Silva", conversa.GetProperty("clienteNome").GetString());

        var outro = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome = "João" }));
        var vinculada = await _ana.PutAsJsonAsync(U($"/api/whatsapp/conversas/{conversa.GetProperty("id").GetGuid()}/cliente"), new { clienteId = outro.GetProperty("id").GetGuid() });
        Assert.Equal("João", (await CorpoAsync(vinculada)).GetProperty("clienteNome").GetString());
    }

    [Fact]
    public async Task O_contato_e_ligado_ao_revendedor_pelo_telefone_ou_a_mao()
    {
        var porTelefone = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/fichas/revendedores"), new { nome = "Rita Revende", telefone = "(11) 99999-8888" }));
        await ChegaAsync("a");

        var conversa = (await ConversasAsync())[0];
        Assert.Equal(porTelefone.GetProperty("id").GetGuid(), conversa.GetProperty("revendedorId").GetGuid());
        Assert.Equal("Rita Revende", conversa.GetProperty("revendedorNome").GetString());
        Assert.Equal(JsonValueKind.Null, conversa.GetProperty("clienteId").ValueKind);

        var outro = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/fichas/revendedores"), new { nome = "Paulo" }));
        var id = conversa.GetProperty("id").GetGuid();
        var vinculada = await _ana.PutAsJsonAsync(U($"/api/whatsapp/conversas/{id}/revendedor"), new { revendedorId = outro.GetProperty("id").GetGuid() });
        Assert.Equal("Paulo", (await CorpoAsync(vinculada)).GetProperty("revendedorNome").GetString());

        var inexistente = await _ana.PutAsJsonAsync(U($"/api/whatsapp/conversas/{id}/revendedor"), new { revendedorId = Guid.NewGuid() });
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);
    }

    [Fact]
    public async Task A_busca_acha_pelo_nome_do_cadastro_ligado_so_pelo_telefone()
    {
        // Sem o 55 e sem o nono dígito, como o cadastro pode guardar; a conversa não tem nome vindo do WhatsApp.
        await _ana.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome = "Luana", telefone = "(11) 9999-8888" });
        await ChegaAsync("a", deMim: true);

        async Task<int> AchadasAsync(string busca) => (await CorpoAsync(await _ana.GetAsync(U($"/api/whatsapp/conversas?busca={busca}")))).GetArrayLength();

        Assert.Equal(1, await AchadasAsync("luan"));
        Assert.Equal(0, await AchadasAsync("rita"));
    }

    [Fact]
    public async Task Outra_empresa_nao_ve_nem_mexe_nas_conversas()
    {
        await ChegaAsync("a");
        var conversa = await ConversaAsync();

        Assert.Empty((await ConversasAsync(_bia)).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/whatsapp/conversas/{conversa}/mensagens"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/whatsapp/conversas/{conversa}/lida"), null)).StatusCode);
    }

    [Fact]
    public async Task O_recebimento_exige_o_segredo_do_worker()
    {
        using var anonimo = _api.CreateClient();
        var resposta = await anonimo.PostAsJsonAsync(U("/api/interno/whatsapp/mensagens"), new { empresaId = _empresaAna, numeroId = _numero, idNoWhatsapp = "x", telefone = "5511999998888", tipo = "texto", em = DateTimeOffset.UtcNow });

        Assert.Equal(HttpStatusCode.Unauthorized, resposta.StatusCode);
    }
}
