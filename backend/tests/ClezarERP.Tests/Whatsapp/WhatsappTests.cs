using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Tests.Infra;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Whatsapp;

/// <summary>Números e fila de WhatsApp (ADR 0018): validação, ciclo de conexão com gateway fake, eventos e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class WhatsappTests(PostgresFixture postgres) : IAsyncLifetime
{
    private readonly GatewayFalso _gateway = new();
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp, servicos: s => s.AddSingleton<IGatewayDoWhatsapp>(_gateway));
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _ana = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
        _bia = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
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

    private static async Task<Guid> CriarNumeroAsync(HttpClient cliente, string apelido = "Vendas")
    {
        var resposta = await cliente.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido, limiteDiario = 100 });
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        return (await CorpoAsync(resposta)).GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task Cria_o_numero_desconectado_e_recusa_apelido_repetido_ou_vazio()
    {
        var id = await CriarNumeroAsync(_ana);
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal(id, lista[0].GetProperty("id").GetGuid());
        Assert.Equal("Desconectado", lista[0].GetProperty("status").GetString());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido = "Vendas", limiteDiario = 100 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido = "  ", limiteDiario = 100 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/numeros"), new { apelido = "Outro", limiteDiario = 0 })).StatusCode);
    }

    [Fact]
    public async Task Conectar_pede_a_sessao_ao_gateway_e_fica_aguardando_o_qr()
    {
        var id = await CriarNumeroAsync(_ana);

        var resposta = await _ana.PostAsync(U($"/api/whatsapp/numeros/{id}/conectar"), null);

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        Assert.Equal("AguardandoQr", (await CorpoAsync(resposta)).GetProperty("status").GetString());
        Assert.Equal(id, Assert.Single(_gateway.Iniciadas));
    }

    [Fact]
    public async Task Falha_do_gateway_nao_muda_o_status()
    {
        var id = await CriarNumeroAsync(_ana);
        _gateway.Erro = "Worker fora do ar.";

        var resposta = await _ana.PostAsync(U($"/api/whatsapp/numeros/{id}/conectar"), null);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/whatsapp/numeros")));
        Assert.Equal("Desconectado", lista[0].GetProperty("status").GetString());
    }

    [Fact]
    public async Task So_remove_numero_desconectado_e_sem_historico()
    {
        var livre = await CriarNumeroAsync(_ana, "Livre");
        var conectado = await CriarNumeroAsync(_ana, "Conectado");
        await _ana.PostAsync(U($"/api/whatsapp/numeros/{conectado}/conectar"), null);
        var comHistorico = await CriarNumeroAsync(_ana, "Historico");
        await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = comHistorico, destino = "11999998888", texto = "Oi" });

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.DeleteAsync(U($"/api/whatsapp/numeros/{conectado}"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.DeleteAsync(U($"/api/whatsapp/numeros/{comHistorico}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await _ana.DeleteAsync(U($"/api/whatsapp/numeros/{livre}"))).StatusCode);
    }

    [Fact]
    public async Task Enfileira_com_o_telefone_normalizado_e_valida_destino_e_texto()
    {
        var id = await CriarNumeroAsync(_ana);

        var criada = await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = id, destino = "(11) 99999-8888", texto = "  Olá!  " });

        Assert.Equal(HttpStatusCode.Created, criada.StatusCode);
        var mensagem = await CorpoAsync(criada);
        Assert.Equal("5511999998888", mensagem.GetProperty("destino").GetString());
        Assert.Equal("Olá!", mensagem.GetProperty("texto").GetString());
        Assert.Equal("Pendente", mensagem.GetProperty("status").GetString());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = id, destino = "123", texto = "Oi" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = id, destino = "11999998888", texto = " " })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = Guid.NewGuid(), destino = "11999998888", texto = "Oi" })).StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_usa_os_numeros_da_outra()
    {
        var daAna = await CriarNumeroAsync(_ana);

        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/whatsapp/numeros")))).GetArrayLength());
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/whatsapp/numeros/{daAna}/conectar"), null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U("/api/whatsapp/mensagens"), new { numeroId = daAna, destino = "11999998888", texto = "Oi" })).StatusCode);
    }

    [Fact]
    public async Task O_evento_de_status_chega_so_a_empresa_dona_do_numero()
    {
        var id = await CriarNumeroAsync(_ana);
        using var cancelar = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var daAna = LerPrimeiroEventoAsync(_ana, cancelar.Token);
        var daBia = LerPrimeiroEventoAsync(_bia, cancelar.Token);
        await Task.Delay(500, cancelar.Token); // dá tempo de os dois assinarem

        await _ana.PostAsync(U($"/api/whatsapp/numeros/{id}/conectar"), null);

        Assert.Contains("AguardandoQr", await daAna, StringComparison.Ordinal);
        await cancelar.CancelAsync();
        Assert.Null(await daBia);
    }

    private static async Task<string?> LerPrimeiroEventoAsync(HttpClient cliente, CancellationToken ct)
    {
        try
        {
            using var resposta = await cliente.GetAsync(U("/api/whatsapp/eventos"), HttpCompletionOption.ResponseHeadersRead, ct);
            using var leitor = new StreamReader(await resposta.Content.ReadAsStreamAsync(ct));
            while (await leitor.ReadLineAsync(ct) is { } linha)
            {
                if (linha.StartsWith("data:", StringComparison.Ordinal))
                {
                    return linha;
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Ninguém publicou para esta empresa: o teste espera exatamente isso.
        }

        return null;
    }
}
