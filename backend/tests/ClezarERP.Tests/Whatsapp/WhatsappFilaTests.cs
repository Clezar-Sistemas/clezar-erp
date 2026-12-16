using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Api.Infraestrutura.Whatsapp;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Tests.Infra;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Whatsapp;

/// <summary>A fila de WhatsApp de ponta a ponta com o worker de mentira: despacho, resultado de cada envio e varredura.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class WhatsappFilaTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string Segredo = "segredo-de-teste-do-worker";

    private readonly GatewayFalso _gateway = new();
    private readonly RelogioDeTeste _relogio = new();
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;
    private HttpClient _worker = null!;
    private Guid _empresaAna;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp, servicos: s =>
        {
            s.AddSingleton<IGatewayDoWhatsapp>(_gateway);
            s.AddSingleton<TimeProvider>(_relogio);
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

    private async Task<Guid> NumeroAsync(string apelido = "Vendas", bool conectado = true)
    {
        var resposta = await _ana.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido });
        var id = (await CorpoAsync(resposta)).GetProperty("id").GetGuid();
        if (conectado)
        {
            Assert.Equal(HttpStatusCode.NoContent, (await EventoAsync(id, "pronto", dados: "5511988887777")).StatusCode);
        }

        return id;
    }

    private Task<HttpResponseMessage> EventoAsync(Guid numeroId, string tipo, Guid? mensagemId = null, string? dados = null, Guid? empresaId = null) =>
        _worker.PostAsJsonAsync(U("/api/interno/whatsapp/eventos"), new { empresaId = empresaId ?? _empresaAna, numeroId, tipo, mensagemId, dados });

    private async Task<Guid> EnfileirarAsync(Guid numeroId, string texto = "Oi")
    {
        var resposta = await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId, destino = "11999998888", texto });
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        return (await CorpoAsync(resposta)).GetProperty("id").GetGuid();
    }

    private async Task<JsonElement> MensagemAsync(Guid id)
    {
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/mensagens")));
        return lista.EnumerateArray().Single(m => m.GetProperty("id").GetGuid() == id);
    }

    private async Task<string> StatusAsync(Guid mensagemId) => (await MensagemAsync(mensagemId)).GetProperty("status").GetString()!;

    [Fact]
    public async Task Numero_conectado_despacha_na_hora_e_o_worker_confirma()
    {
        var numero = await NumeroAsync();

        var mensagem = await EnfileirarAsync(numero, "Sua encomenda está pronta");

        var enviada = Assert.Single(_gateway.Enviadas);
        Assert.Equal((_empresaAna, numero, mensagem, "5511999998888", "Sua encomenda está pronta"), (enviada.EmpresaId, enviada.NumeroId, enviada.MensagemId, enviada.Destino, enviada.Texto));
        Assert.Empty(enviada.Fotos);
        Assert.Equal("Enviando", await StatusAsync(mensagem));

        Assert.Equal(HttpStatusCode.NoContent, (await EventoAsync(numero, "enviada", mensagem)).StatusCode);
        var final = await MensagemAsync(mensagem);
        Assert.Equal("Enviada", final.GetProperty("status").GetString());
        Assert.NotEqual(JsonValueKind.Null, final.GetProperty("enviadaEm").ValueKind);
    }

    [Fact]
    public async Task Numero_desconectado_segura_a_fila_ate_conectar()
    {
        var numero = await NumeroAsync(conectado: false);
        var mensagem = await EnfileirarAsync(numero);
        Assert.Empty(_gateway.Enviadas);
        Assert.Equal("Pendente", await StatusAsync(mensagem));

        await EventoAsync(numero, "pronto", dados: "5511988887777");

        Assert.Equal(mensagem, Assert.Single(_gateway.Enviadas).MensagemId);
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal("Conectado", lista[0].GetProperty("status").GetString());
        Assert.Equal("5511988887777", lista[0].GetProperty("telefone").GetString());
    }

    [Fact]
    public async Task Falha_volta_para_a_fila_com_espera_e_desiste_na_terceira()
    {
        var numero = await NumeroAsync();
        var mensagem = await EnfileirarAsync(numero);

        await EventoAsync(numero, "falhou", mensagem, "Número sem WhatsApp");
        var primeira = await MensagemAsync(mensagem);
        Assert.Equal("Pendente", primeira.GetProperty("status").GetString());
        Assert.Equal(1, primeira.GetProperty("tentativas").GetInt32());
        Assert.Equal("Número sem WhatsApp", primeira.GetProperty("erro").GetString());
        Assert.Single(_gateway.Enviadas); // a espera impede reenviar na hora

        for (var i = 0; i < 2; i++)
        {
            _relogio.Avancar(TimeSpan.FromMinutes(5));
            await VarrerAsync();
            await EventoAsync(numero, "falhou", mensagem, "Número sem WhatsApp");
        }

        var ultima = await MensagemAsync(mensagem);
        Assert.Equal("Falhou", ultima.GetProperty("status").GetString());
        Assert.Equal(3, ultima.GetProperty("tentativas").GetInt32());
    }

    [Fact]
    public async Task Manda_ao_worker_so_um_lote_por_vez_e_o_resto_segue_conforme_ele_confirma()
    {
        var numero = await NumeroAsync();
        var mensagens = new List<Guid>();
        for (var i = 0; i < 12; i++)
        {
            mensagens.Add(await EnfileirarAsync(numero, $"m{i}"));
        }

        Assert.Equal(10, _gateway.Enviadas.Count);

        await EventoAsync(numero, "enviada", mensagens[0]);
        Assert.Equal(11, _gateway.Enviadas.Count);
        Assert.Equal(mensagens[10], _gateway.Enviadas[10].MensagemId); // na ordem em que entraram
    }

    [Fact]
    public async Task Worker_fora_do_ar_nao_gasta_tentativa()
    {
        var numero = await NumeroAsync();
        _gateway.Erro = "O serviço de WhatsApp está fora do ar.";

        var mensagem = await EnfileirarAsync(numero);

        var m = await MensagemAsync(mensagem);
        Assert.Equal("Pendente", m.GetProperty("status").GetString());
        Assert.Equal(0, m.GetProperty("tentativas").GetInt32());

        _gateway.Erro = null;
        _relogio.Avancar(TimeSpan.FromMinutes(1));
        await VarrerAsync();
        Assert.Equal(mensagem, Assert.Single(_gateway.Enviadas).MensagemId);
    }

    [Fact]
    public async Task Limite_diario_adia_a_fila_inteira_sem_gastar_tentativas()
    {
        var numero = await NumeroAsync(conectado: false);
        var mensagens = new List<Guid>();
        for (var i = 0; i < 12; i++)
        {
            mensagens.Add(await EnfileirarAsync(numero, $"m{i}"));
        }

        _gateway.Cota = 1;
        await EventoAsync(numero, "pronto", dados: "5511988887777");
        _relogio.Avancar(TimeSpan.FromMinutes(1));
        await VarrerAsync();

        Assert.Equal(1, _gateway.Recusadas); // um pedido recusado basta: o resto nem é tentado
        await EventoAsync(numero, "enviada", mensagens[0]);
        foreach (var id in mensagens.Skip(1))
        {
            var m = await MensagemAsync(id);
            Assert.Equal("Pendente", m.GetProperty("status").GetString());
            Assert.Equal(0, m.GetProperty("tentativas").GetInt32());
        }

        _gateway.Cota = null;
        _relogio.Avancar(TimeSpan.FromMinutes(15));
        await VarrerAsync();
        Assert.Equal(mensagens[1], _gateway.Enviadas[1].MensagemId);
    }

    [Fact]
    public async Task Falha_segura_as_seguintes_do_mesmo_contato_na_ordem_e_sem_gastar_tentativa_delas()
    {
        var numero = await NumeroAsync();
        var oi = await EnfileirarAsync(numero, "oi");
        var tudoBem = await EnfileirarAsync(numero, "tudo bem");

        // O worker avisa a que falhou e depois as que ele segurou por causa dela.
        await EventoAsync(numero, "falhou", oi, "Falha ao enviar.");
        await EventoAsync(numero, "falhou", tudoBem, "A mensagem anterior para este contato não saiu.");
        var depois = await EnfileirarAsync(numero, "ainda ai?");

        Assert.Equal(2, _gateway.Enviadas.Count); // a nova não passa na frente
        Assert.Equal(0, (await MensagemAsync(tudoBem)).GetProperty("tentativas").GetInt32());

        _relogio.Avancar(TimeSpan.FromMinutes(2));
        await VarrerAsync();
        Assert.Equal([oi, tudoBem, depois], _gateway.Enviadas.Skip(2).Select(e => e.MensagemId));
    }

    [Fact]
    public async Task Aviso_de_falha_repetido_nao_gasta_outra_tentativa()
    {
        var numero = await NumeroAsync();
        var mensagem = await EnfileirarAsync(numero);

        await EventoAsync(numero, "falhou", mensagem, "Número sem WhatsApp");
        Assert.Equal(HttpStatusCode.NoContent, (await EventoAsync(numero, "falhou", mensagem, "Número sem WhatsApp")).StatusCode);

        Assert.Equal(1, (await MensagemAsync(mensagem)).GetProperty("tentativas").GetInt32());
    }

    [Fact]
    public async Task Aviso_de_mensagem_desconhecida_e_aceito_para_o_worker_nao_apagar_a_sessao()
    {
        var numero = await NumeroAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await EventoAsync(numero, "enviada", Guid.NewGuid())).StatusCode);
    }

    [Fact]
    public async Task Envio_preso_depois_de_um_reinicio_do_worker_volta_para_a_fila()
    {
        var numero = await NumeroAsync();
        var mensagem = await EnfileirarAsync(numero);
        Assert.Equal("Enviando", await StatusAsync(mensagem));

        _relogio.Avancar(TimeSpan.FromMinutes(11));
        await VarrerAsync();

        var m = await MensagemAsync(mensagem);
        Assert.Equal(1, m.GetProperty("tentativas").GetInt32());
        Assert.NotEqual("Enviando", m.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("X-Forwarded-For", "100.64.0.9")]
    [InlineData("X-Forwarded-Proto", "https")]
    public async Task Rota_interna_nao_existe_para_quem_chega_por_proxy_mesmo_com_o_segredo_certo(string cabecalho, string valor)
    {
        var numero = await NumeroAsync();

        // O Tailscale Serve acrescenta X-Forwarded-*: o worker, que fala direto pela rede do compose, nunca.
        using var pedido = new HttpRequestMessage(HttpMethod.Post, U("/api/interno/whatsapp/eventos"))
        {
            Content = JsonContent.Create(new { empresaId = _empresaAna, numeroId = numero, tipo = "desconectado" }),
        };
        pedido.Headers.Add(cabecalho, valor);
        Assert.Equal(HttpStatusCode.NotFound, (await _worker.SendAsync(pedido)).StatusCode);

        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal("Conectado", lista[0].GetProperty("status").GetString());
    }

    [Fact]
    public async Task Evento_so_vale_com_o_segredo_certo_e_para_numero_da_propria_empresa()
    {
        var numero = await NumeroAsync();

        using var semSegredo = _api.CreateClient();
        var recusado = await semSegredo.PostAsJsonAsync(U("/api/interno/whatsapp/eventos"), new { empresaId = _empresaAna, numeroId = numero, tipo = "desconectado" });
        Assert.Equal(HttpStatusCode.Unauthorized, recusado.StatusCode);

        using var errado = _api.CreateClient();
        errado.DefaultRequestHeaders.Add(WhatsappWorkerOptions.CabecalhoDoSegredo, "outro-segredo");
        Assert.Equal(HttpStatusCode.Unauthorized, (await errado.PostAsJsonAsync(U("/api/interno/whatsapp/eventos"), new { empresaId = _empresaAna, numeroId = numero, tipo = "desconectado" })).StatusCode);

        // O número da Ana, dito como se fosse de outra empresa: o RLS esconde e o evento não acha nada.
        var daBia = await EventoAsync(numero, "desconectado", empresaId: Guid.NewGuid());
        Assert.Equal(HttpStatusCode.NotFound, daBia.StatusCode);

        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal("Conectado", lista[0].GetProperty("status").GetString());
    }

    [Fact]
    public async Task Evento_desconhecido_ou_qr_vazio_e_recusado_e_o_qr_chega_pelo_SSE_sem_ser_gravado()
    {
        var numero = await NumeroAsync(conectado: false);
        Assert.Equal(HttpStatusCode.BadRequest, (await EventoAsync(numero, "qualquer-coisa")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await EventoAsync(numero, "qr", dados: " ")).StatusCode);

        using var cancelar = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var ouvindo = LerEventosAsync(_ana, 2, cancelar.Token);
        await Task.Delay(500, cancelar.Token);

        await EventoAsync(numero, "qr", dados: "2@QR-DE-TESTE");

        var recebidos = await ouvindo;
        var qr = Assert.Single(recebidos, linha => linha.Contains("2@QR-DE-TESTE", StringComparison.Ordinal));
        Assert.Contains("\"tipo\":\"qr\"", qr, StringComparison.Ordinal); // camelCase: é o que o desktop lê
        Assert.Contains("\"numeroId\":", qr, StringComparison.Ordinal);
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal("AguardandoQr", lista[0].GetProperty("status").GetString());
        Assert.DoesNotContain("QR-DE-TESTE", lista.GetRawText(), StringComparison.Ordinal);
    }

    private string Foto(Guid? empresa = null, string nome = "0123456789abcdef0123456789abcdef.jpg") => $"http://localhost/imagens/{empresa ?? _empresaAna}/{nome}";

    [Fact]
    public async Task Mensagem_com_fotos_da_empresa_vai_ao_worker_na_ordem_e_pode_ser_so_de_fotos()
    {
        var numero = await NumeroAsync();
        var fotos = new[] { Foto(nome: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg"), Foto(nome: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.png") };

        var resposta = await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = numero, destino = "11999998888", texto = "", fotos });

        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        Assert.Equal(2, (await CorpoAsync(resposta)).GetProperty("quantidadeDeFotos").GetInt32());
        Assert.Equal(fotos, Assert.Single(_gateway.Enviadas).Fotos);
    }

    [Theory]
    [InlineData("outra-empresa")]
    [InlineData("site-externo")]
    [InlineData("com-caminho")]
    [InlineData("extensao")]
    public async Task Recusa_foto_que_nao_e_da_empresa_ou_tem_formato_estranho(string caso)
    {
        var numero = await NumeroAsync();
        var foto = caso switch
        {
            "outra-empresa" => Foto(Guid.NewGuid()),
            "site-externo" => "https://exemplo.com/foto.jpg",
            "com-caminho" => Foto(nome: "../../segredo.jpg"),
            _ => Foto(nome: "0123456789abcdef0123456789abcdef.svg"),
        };

        var resposta = await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = numero, destino = "11999998888", texto = "Oi", fotos = new[] { foto } });

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Empty(_gateway.Enviadas);
    }

    [Fact]
    public async Task Recusa_mais_de_dez_fotos_e_mensagem_sem_texto_nem_foto()
    {
        var numero = await NumeroAsync();
        var onze = Enumerable.Range(0, 11).Select(i => Foto(nome: $"{i:x32}.jpg")).ToArray();

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = numero, destino = "11999998888", texto = "Oi", fotos = onze })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = numero, destino = "11999998888", texto = " " })).StatusCode);
    }

    [Fact]
    public async Task Envio_parcial_nao_tenta_de_novo_para_nao_repetir_o_que_ja_chegou()
    {
        var numero = await NumeroAsync();
        var mensagem = await EnfileirarAsync(numero);

        await EventoAsync(numero, "parcial", mensagem, "O texto foi, mas a foto 2 não pôde ser baixada.");

        var m = await MensagemAsync(mensagem);
        Assert.Equal("Falhou", m.GetProperty("status").GetString());
        Assert.Equal("O texto foi, mas a foto 2 não pôde ser baixada.", m.GetProperty("erro").GetString());
        _relogio.Avancar(TimeSpan.FromHours(1));
        await VarrerAsync();
        Assert.Single(_gateway.Enviadas); // não saiu de novo
    }

    [Fact]
    public async Task A_tela_recebe_o_resultado_da_mensagem_com_o_motivo_da_falha()
    {
        var numero = await NumeroAsync();
        var mensagem = await EnfileirarAsync(numero);
        using var cancelar = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var ouvindo = LerEventosAsync(_ana, 1, cancelar.Token);
        await Task.Delay(500, cancelar.Token);

        await EventoAsync(numero, "parcial", mensagem, "A foto 2 falhou.");

        var linha = Assert.Single(await ouvindo);
        Assert.Contains("\"tipo\":\"mensagem\"", linha, StringComparison.Ordinal);
        Assert.Contains("Falhou", linha, StringComparison.Ordinal);
        Assert.Contains("A foto 2 falhou.", linha, StringComparison.Ordinal);
        Assert.Contains("5511999998888", linha, StringComparison.Ordinal);
    }

    private static async Task<List<string>> LerEventosAsync(HttpClient cliente, int quantidade, CancellationToken ct)
    {
        var linhas = new List<string>();
        try
        {
            using var resposta = await cliente.GetAsync(U("/api/whatsapp/eventos"), HttpCompletionOption.ResponseHeadersRead, ct);
            using var leitor = new StreamReader(await resposta.Content.ReadAsStreamAsync(ct));
            while (linhas.Count < quantidade && await leitor.ReadLineAsync(ct) is { } linha)
            {
                if (linha.StartsWith("data:", StringComparison.Ordinal))
                {
                    linhas.Add(linha);
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Devolve o que chegou até o prazo.
        }

        return linhas;
    }

    private async Task VarrerAsync()
    {
        await using var escopo = _api.Services.CreateAsyncScope();
        escopo.ServiceProvider.GetRequiredService<IEmpresaDoProcesso>().Definir(_empresaAna);
        await escopo.ServiceProvider.GetRequiredService<IDespachanteDeWhatsapp>().VarrerAsync(CancellationToken.None);
    }

    private sealed class RelogioDeTeste : TimeProvider
    {
        private TimeSpan _adiantado = TimeSpan.Zero;

        public void Avancar(TimeSpan tempo) => _adiantado += tempo;

        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + _adiantado;
    }
}
