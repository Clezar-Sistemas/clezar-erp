using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Api.Infraestrutura.Erros;
using ClezarERP.Api.Infraestrutura.Observabilidade;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Excecoes;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Serilog;
using Serilog.Events;

namespace ClezarERP.Tests.Plataforma;

[Collection(PostgresCollection.Nome)]
public sealed class NucleoDaApiTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string Senha = "Outra-Senha-456";

    private ApiFactory _api = null!;
    private HttpClient _http = null!;

    public Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        _http = _api.CreateClient();
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        _http.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private async Task<HttpClient> AdminAsync()
    {
        var inicial = await _http.PostAsJsonAsync(
            U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });
        SessaoAutenticada sessao;
        if (inicial.StatusCode == HttpStatusCode.OK)
        {
            var temporaria = (await inicial.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
            var cliente = Como(temporaria.AccessToken);
            var troca = await cliente.PostAsJsonAsync(
                U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = Senha });
            troca.EnsureSuccessStatusCode();
            sessao = (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }
        else
        {
            var definitiva = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = Senha });
            definitiva.EnsureSuccessStatusCode();
            sessao = (await definitiva.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }

        return Como(sessao.AccessToken);
    }

    private HttpClient Como(string accessToken)
    {
        var cliente = _api.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return cliente;
    }

    private static async Task<(int Status, JsonElement Corpo)> ProblemaDeAsync(Exception excecao)
    {
        var servicos = new ServiceCollection().AddProblemDetails().AddLogging().BuildServiceProvider();
        var http = new DefaultHttpContext { RequestServices = servicos };
        http.Response.Body = new MemoryStream();
        var tratador = new TratadorDeExcecoes(
            servicos.GetRequiredService<IProblemDetailsService>(), NullLogger<TratadorDeExcecoes>.Instance);

        var tratado = await tratador.TryHandleAsync(http, excecao, CancellationToken.None);

        Assert.True(tratado);
        http.Response.Body.Position = 0;
        return (http.Response.StatusCode, await JsonSerializer.DeserializeAsync<JsonElement>(http.Response.Body));
    }

    // ---------- #42 erros e validação ----------

    [Fact]
    public async Task Regra_de_negocio_vira_422_com_a_mensagem()
    {
        var (status, corpo) = await ProblemaDeAsync(new RegraDeNegocioException("Estoque insuficiente."));

        Assert.Equal(422, status);
        Assert.Equal("Estoque insuficiente.", corpo.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Conflito_de_concorrencia_vira_409()
    {
        var (status, _) = await ProblemaDeAsync(new DbUpdateConcurrencyException());

        Assert.Equal(409, status);
    }

    [Fact]
    public async Task Erro_inesperado_vira_500_sem_vazar_detalhes()
    {
        var (status, corpo) = await ProblemaDeAsync(new InvalidOperationException("senha-do-banco=hunter2 em Npgsql.Foo"));

        Assert.Equal(500, status);
        var texto = corpo.GetRawText();
        Assert.DoesNotContain("hunter2", texto, StringComparison.Ordinal);
        Assert.DoesNotContain("Npgsql", texto, StringComparison.Ordinal);
        Assert.DoesNotContain("StackTrace", texto, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Validacao_devolve_400_com_a_lista_de_campos()
    {
        var admin = await AdminAsync();

        var resposta = await admin.PostAsJsonAsync(
            U("/api/administracao/usuarios"), new { nome = "A", login = "inválido!", senhaTemporaria = "", empresaIds = Array.Empty<Guid>() });

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        var corpo = await resposta.Content.ReadAsStringAsync();
        Assert.True(JsonElement.Parse(corpo).TryGetProperty("errors", out var erros), corpo);
        Assert.True(erros.TryGetProperty("Nome", out _));
        Assert.True(erros.TryGetProperty("Login", out _));
        Assert.True(erros.TryGetProperty("SenhaTemporaria", out _));
    }

    // ---------- #43 auditoria ----------

    [Fact]
    public async Task Auditoria_registra_criacao_alteracao_e_exclusao_com_usuario_e_empresa()
    {
        var empresa = Guid.NewGuid();
        var texto = $"audit-{Guid.NewGuid():N}";
        Guid id;

        await using (var db = postgres.CriarContextoDaEmpresa(empresa))
        {
            var nota = new Anotacao { Texto = texto };
            db.Anotacoes.Add(nota);
            await db.SaveChangesAsync();
            id = nota.Id;

            nota.Texto = texto + "-editada";
            await db.SaveChangesAsync();

            db.Anotacoes.Remove(nota);
            await db.SaveChangesAsync();
        }

        await using var leitura = postgres.CriarContextoDaEmpresa(empresa);
        var registros = await leitura.AuditLogs.Where(a => a.EntidadeId == id.ToString()).OrderBy(a => a.CriadoEm).ToListAsync();

        Assert.Equal(["Criado", "Alterado", "Excluido"], registros.Select(r => r.Acao).ToArray());
        Assert.All(registros, r => Assert.Equal(empresa, r.EmpresaId));
        Assert.Contains("antes", registros[1].Alteracoes, StringComparison.Ordinal);
        Assert.Contains(texto + "-editada", registros[1].Alteracoes, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Auditoria_de_uma_empresa_nao_aparece_para_outra()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        await using (var db = postgres.CriarContextoDaEmpresa(a))
        {
            db.Anotacoes.Add(new Anotacao { Texto = "segredo-de-a" });
            await db.SaveChangesAsync();
        }

        await using var daB = postgres.CriarContextoDaEmpresa(b);

        Assert.DoesNotContain(await daB.AuditLogs.ToListAsync(), r => r.Alteracoes.Contains("segredo-de-a", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Auditoria_e_imutavel_para_a_aplicacao()
    {
        var empresa = Guid.NewGuid();
        await using (var db = postgres.CriarContextoDaEmpresa(empresa))
        {
            db.Anotacoes.Add(new Anotacao { Texto = "x" });
            await db.SaveChangesAsync();
        }

        await using var app = postgres.CriarContextoDaEmpresa(empresa);

        var alterar = await Assert.ThrowsAsync<Npgsql.PostgresException>(
            () => app.Database.ExecuteSqlRawAsync("update audit_logs set acao = 'Adulterado'"));
        var apagar = await Assert.ThrowsAsync<Npgsql.PostgresException>(
            () => app.Database.ExecuteSqlRawAsync("delete from audit_logs"));

        Assert.Equal("42501", alterar.SqlState);
        Assert.Equal("42501", apagar.SqlState);
    }

    [Fact]
    public async Task Auditoria_nunca_guarda_senha_nem_hash()
    {
        var admin = await AdminAsync();
        var empresa = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = $"E {Guid.NewGuid():N}" });
        var empresaId = (await empresa.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var login = $"aud{Guid.NewGuid():N}"[..14];
        (await admin.PostAsJsonAsync(
            U("/api/administracao/usuarios"),
            new { nome = "Auditado", login, senhaTemporaria = "Temporaria-789", empresaIds = new[] { empresaId } })).EnsureSuccessStatusCode();

        await using var db = postgres.CriarContextoDaEmpresa(null);
        var registros = (await db.AuditLogs.Where(a => a.Entidade == "Usuario").ToListAsync())
            .Where(a => a.Alteracoes.Contains(login, StringComparison.Ordinal)).ToList();

        Assert.NotEmpty(registros);
        Assert.All(registros, r =>
        {
            Assert.DoesNotContain("senhaHash", r.Alteracoes, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("Temporaria-789", r.Alteracoes, StringComparison.Ordinal);
            Assert.DoesNotContain("AQAAAA", r.Alteracoes, StringComparison.Ordinal); // prefixo de hash do Identity
        });
    }

    // ---------- #44 idempotência ----------

    private static HttpRequestMessage CriarEmpresa(string nome, string? chave)
    {
        var requisicao = new HttpRequestMessage(HttpMethod.Post, U("/api/administracao/empresas")) { Content = JsonContent.Create(new { nome }) };
        if (chave is not null)
        {
            requisicao.Headers.Add("Idempotency-Key", chave);
        }

        return requisicao;
    }

    private static async Task<int> ContarEmpresasAsync(HttpClient admin, string nome)
    {
        var empresas = (await admin.GetFromJsonAsync<JsonElement>(U($"/api/administracao/empresas?filtro=nome:{Uri.EscapeDataString(nome)}"))).GetProperty("itens").EnumerateArray();
        return empresas.Count(e => e.GetProperty("nome").GetString() == nome);
    }

    [Fact]
    public async Task Mesma_chave_e_mesma_requisicao_nao_duplica_e_devolve_a_resposta_original()
    {
        var admin = await AdminAsync();
        var nome = $"Idem {Guid.NewGuid():N}";
        var chave = Guid.NewGuid().ToString("N");

        var primeira = await admin.SendAsync(CriarEmpresa(nome, chave));
        var segunda = await admin.SendAsync(CriarEmpresa(nome, chave));

        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        Assert.Equal(HttpStatusCode.OK, segunda.StatusCode);
        Assert.True(segunda.Headers.Contains("Idempotency-Replayed"));
        Assert.Equal(
            (await primeira.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid(),
            (await segunda.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid());
        Assert.Equal(1, await ContarEmpresasAsync(admin, nome));
    }

    [Fact]
    public async Task Mesma_chave_com_outra_requisicao_e_rejeitada()
    {
        var admin = await AdminAsync();
        var chave = Guid.NewGuid().ToString("N");
        (await admin.SendAsync(CriarEmpresa($"A {Guid.NewGuid():N}", chave))).EnsureSuccessStatusCode();

        var outra = await admin.SendAsync(CriarEmpresa($"B {Guid.NewGuid():N}", chave));

        Assert.Equal(HttpStatusCode.UnprocessableEntity, outra.StatusCode);
    }

    [Fact]
    public async Task Sem_chave_cada_requisicao_executa()
    {
        var admin = await AdminAsync();
        var nome = $"Sem {Guid.NewGuid():N}";

        (await admin.SendAsync(CriarEmpresa(nome, null))).EnsureSuccessStatusCode();
        (await admin.SendAsync(CriarEmpresa(nome, null))).EnsureSuccessStatusCode();

        Assert.Equal(2, await ContarEmpresasAsync(admin, nome));
    }

    [Fact]
    public async Task Requisicoes_simultaneas_com_a_mesma_chave_criam_apenas_um_registro()
    {
        var admin = await AdminAsync();
        var nome = $"Paralelo {Guid.NewGuid():N}";
        var chave = Guid.NewGuid().ToString("N");

        var respostas = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => admin.SendAsync(CriarEmpresa(nome, chave))));

        Assert.All(respostas, r => Assert.True(r.StatusCode is HttpStatusCode.OK or HttpStatusCode.Conflict, $"status {(int)r.StatusCode}"));
        Assert.Contains(respostas, r => r.StatusCode == HttpStatusCode.OK);
        Assert.Equal(1, await ContarEmpresasAsync(admin, nome));
    }

    // ---------- #46 logs e health ----------

    [Fact]
    public async Task Correlation_id_e_devolvido_e_um_valor_inseguro_e_substituido()
    {
        using var valido = new HttpRequestMessage(HttpMethod.Get, U("/health"));
        valido.Headers.Add("X-Correlation-Id", "abc-12345678");
        using var inseguro = new HttpRequestMessage(HttpMethod.Get, U("/health"));
        inseguro.Headers.Add("X-Correlation-Id", "x y\tz");

        var r1 = await _http.SendAsync(valido);
        var r2 = await _http.SendAsync(inseguro);

        Assert.Equal("abc-12345678", r1.Headers.GetValues("X-Correlation-Id").Single());
        Assert.NotEqual("x y\tz", r2.Headers.GetValues("X-Correlation-Id").Single());
    }

    [Fact]
    public async Task Logs_carregam_o_correlation_id_e_nunca_a_senha()
    {
        const string senhaSecreta = "SenhaSuperSecreta-9";
        using var login = new HttpRequestMessage(HttpMethod.Post, U("/api/auth/login"))
        {
            Content = JsonContent.Create(new { login = "alguem", senha = senhaSecreta }),
        };
        login.Headers.Add("X-Correlation-Id", "corr-logs-0001");

        await _http.SendAsync(login);

        Assert.DoesNotContain(senhaSecreta, _api.Logs.Texto, StringComparison.Ordinal);
        Assert.Contains(
            _api.Logs.Eventos,
            e => e.Properties.TryGetValue("CorrelationId", out var v) && v.ToString().Contains("corr-logs-0001", StringComparison.Ordinal));
    }

    [Fact]
    public void Destructuring_mascara_propriedades_sensiveis()
    {
        var capturados = new LogsCapturados();
        using var log = new LoggerConfiguration().Destructure.With<MascaraDeSegredos>().WriteTo.Sink(capturados).CreateLogger();

        log.Information("Recebido {@Dados}", new { Login = "ana", Senha = "abc123", RefreshToken = "tok", Nome = "Ana" });

        var texto = capturados.Texto;
        Assert.DoesNotContain("abc123", texto, StringComparison.Ordinal);
        Assert.DoesNotContain("tok\"", texto, StringComparison.Ordinal);
        Assert.Contains("***", texto, StringComparison.Ordinal);
        Assert.Contains("ana", texto, StringComparison.Ordinal);
        Assert.Equal(LogEventLevel.Information, capturados.Eventos.Single().Level);
    }

    [Fact]
    public async Task Readiness_responde_200_com_banco_e_503_sem_banco()
    {
        Assert.Equal(HttpStatusCode.OK, (await _http.GetAsync(U("/health/ready"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _http.GetAsync(U("/health/live"))).StatusCode);

        await using var semBanco = new ApiFactory("Host=127.0.0.1;Port=1;Database=x;Username=x;Password=x;Timeout=2;Command Timeout=2", bootstrap: false);
        using var cliente = semBanco.CreateClient();

        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await cliente.GetAsync(U("/health/ready"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync(U("/health/live"))).StatusCode);
    }
}
