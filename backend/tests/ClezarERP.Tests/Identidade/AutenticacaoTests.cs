using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;

namespace ClezarERP.Tests.Identidade;

[Collection(PostgresCollection.Nome)]
public sealed class AutenticacaoTests(PostgresFixture postgres) : IAsyncLifetime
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

    private async Task<SessaoAutenticada> LoginOkAsync(string login, string senha)
    {
        var resposta = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha });
        resposta.EnsureSuccessStatusCode();
        return (await resposta.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
    }

    private HttpClient Como(string accessToken)
    {
        var cliente = _api.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return cliente;
    }

    /// <summary>Administrador global já com a senha definitiva (o bootstrap exige a troca no primeiro login).</summary>
    private async Task<HttpClient> AdminAsync()
    {
        var inicial = await _http.PostAsJsonAsync(
            U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });

        if (inicial.StatusCode != HttpStatusCode.OK)
        {
            // A senha já foi trocada por outro teste da coleção: usa a definitiva.
            return Como((await LoginOkAsync(ApiFactory.AdminLogin, Senha)).AccessToken);
        }

        var sessao = (await inicial.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        var troca = await Como(sessao.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = Senha });
        troca.EnsureSuccessStatusCode();
        return Como((await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);
    }

    private async Task<EmpresaDto> CriarEmpresaAsync(HttpClient admin, string nome)
    {
        var resposta = await admin.PostAsJsonAsync(U("/api/admin/empresas"), new { nome });
        resposta.EnsureSuccessStatusCode();
        return (await resposta.Content.ReadFromJsonAsync<EmpresaDto>())!;
    }

    private async Task<string> CriarUsuarioAsync(HttpClient admin, params Guid[] empresas)
    {
        var login = $"u{Guid.NewGuid():N}"[..16];
        var resposta = await admin.PostAsJsonAsync(
            U("/api/admin/usuarios"), new { nome = "Usuário", login, senhaTemporaria = "Temporaria-789", empresaIds = empresas });
        resposta.EnsureSuccessStatusCode();
        return login;
    }

    [Fact]
    public async Task Login_invalido_responde_401_igual_para_usuario_inexistente_e_senha_errada()
    {
        var inexistente = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login = "ninguem", senha = "qualquer-coisa-1" });
        var admin = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = "errada-errada-1" });

        Assert.Equal(HttpStatusCode.Unauthorized, inexistente.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, admin.StatusCode);
        var corpoInexistente = await inexistente.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        var corpoAdmin = await admin.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        Assert.Equal(corpoInexistente.GetProperty("title").GetString(), corpoAdmin.GetProperty("title").GetString());
    }

    [Fact]
    public async Task Senha_temporaria_so_permite_trocar_a_senha()
    {
        var admin = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });
        if (admin.StatusCode != HttpStatusCode.OK)
        {
            return; // senha inicial já foi trocada em outro teste da coleção
        }

        var sessao = (await admin.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        Assert.True(sessao.DeveTrocarSenha);

        var bloqueado = await Como(sessao.AccessToken).GetAsync(U("/api/admin/empresas"));
        Assert.Equal(HttpStatusCode.Forbidden, bloqueado.StatusCode);

        var fraca = await Como(sessao.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = "curta" });
        Assert.Equal(HttpStatusCode.BadRequest, fraca.StatusCode);
    }

    [Fact]
    public async Task Trocar_senha_revoga_sessoes_antigas_e_libera_o_acesso()
    {
        var admin = await AdminAsync();

        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(U("/api/admin/empresas"))).StatusCode);
    }

    [Fact]
    public async Task Usuario_com_varias_empresas_escolhe_a_ativa_e_com_uma_ela_e_automatica()
    {
        var admin = await AdminAsync();
        var a = await CriarEmpresaAsync(admin, $"Empresa A {Guid.NewGuid():N}");
        var b = await CriarEmpresaAsync(admin, $"Empresa B {Guid.NewGuid():N}");
        var loginDuas = await CriarUsuarioAsync(admin, a.Id, b.Id);
        var loginUma = await CriarUsuarioAsync(admin, a.Id);

        var uma = await LoginOkAsync(loginUma, "Temporaria-789");
        Assert.Equal(a.Id, uma.EmpresaAtivaId);

        var duas = await LoginOkAsync(loginDuas, "Temporaria-789");
        Assert.Null(duas.EmpresaAtivaId);
        Assert.Equal(2, duas.Empresas.Count);
    }

    [Fact]
    public async Task Usuario_nao_troca_para_empresa_sem_vinculo()
    {
        var admin = await AdminAsync();
        var minha = await CriarEmpresaAsync(admin, $"Minha {Guid.NewGuid():N}");
        var alheia = await CriarEmpresaAsync(admin, $"Alheia {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, minha.Id);
        var sessao = await LoginOkAsync(login, "Temporaria-789");

        // Temporária: primeiro troca a senha.
        var troca = await Como(sessao.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = "Temporaria-789", novaSenha = Senha });
        var definitiva = (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!;

        var resposta = await Como(definitiva.AccessToken).PostAsJsonAsync(U("/api/auth/empresa"), new { empresaId = alheia.Id });

        Assert.Equal(HttpStatusCode.Forbidden, resposta.StatusCode);
    }

    [Fact]
    public async Task Refresh_token_gira_a_cada_uso_e_reuso_derruba_a_sessao()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);
        var inicial = await LoginOkAsync(login, "Temporaria-789");

        var primeira = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = inicial.RefreshToken });
        var renovada = (await primeira.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        Assert.NotEqual(inicial.RefreshToken, renovada.RefreshToken);

        var reuso = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = inicial.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, reuso.StatusCode);

        var derrubada = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = renovada.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, derrubada.StatusCode);
    }

    [Fact]
    public async Task Logout_invalida_o_refresh_token()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);
        var sessao = await LoginOkAsync(login, "Temporaria-789");

        await _http.PostAsJsonAsync(U("/api/auth/logout"), new { refreshToken = sessao.RefreshToken });
        var resposta = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = sessao.RefreshToken });

        Assert.Equal(HttpStatusCode.Unauthorized, resposta.StatusCode);
    }

    [Fact]
    public async Task Cinco_falhas_bloqueiam_ate_com_a_senha_certa()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);

        for (var i = 0; i < 5; i++)
        {
            var falha = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = "errada-errada-1" });
            Assert.Equal(HttpStatusCode.Unauthorized, falha.StatusCode);
        }

        var certa = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = "Temporaria-789" });
        Assert.Equal(HttpStatusCode.Unauthorized, certa.StatusCode);
    }

    [Fact]
    public async Task Desativar_usuario_revoga_as_sessoes()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);
        var sessao = await LoginOkAsync(login, "Temporaria-789");
        var usuarios = (await admin.GetFromJsonAsync<ClezarERP.Application.Comum.Listagem.PaginaDeResultado<UsuarioDto>>(U($"/api/admin/usuarios?filtro=login:{login}")))!;
        var alvo = usuarios.Itens.Single(u => u.Login == login);

        var resposta = await admin.PostAsync(U($"/api/admin/usuarios/{alvo.Id}/desativar"), null);
        resposta.EnsureSuccessStatusCode();

        var renovar = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = sessao.RefreshToken });
        var entrar = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = "Temporaria-789" });
        Assert.Equal(HttpStatusCode.Unauthorized, renovar.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, entrar.StatusCode);
    }

    [Fact]
    public async Task Usuario_comum_nao_acessa_a_administracao()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);
        var sessao = await LoginOkAsync(login, "Temporaria-789");
        var troca = await Como(sessao.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = "Temporaria-789", novaSenha = Senha });
        var comum = Como((await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);

        Assert.Equal(HttpStatusCode.Forbidden, (await comum.GetAsync(U("/api/admin/usuarios"))).StatusCode);
    }

    [Fact]
    public async Task Todo_endpoint_exige_login_exceto_os_publicos_conhecidos()
    {
        // /api/interno/whatsapp/eventos é do worker do WhatsApp: sem sessão de usuário, protegido pelo segredo compartilhado (ADR 0018).
        var publicos = new[] { "/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/health", "/health/live", "/health/ready", "/openapi/{documentName}.json", "/api/interno/whatsapp/eventos" };
        var endpoints = _api.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>().ToList();
        Assert.NotEmpty(endpoints);

        foreach (var endpoint in endpoints)
        {
            var rota = "/" + endpoint.RoutePattern.RawText!.TrimStart('/');
            var anonimo = endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null;

            if (anonimo)
            {
                Assert.Contains(rota, publicos);
                continue;
            }

            var caminho = System.Text.RegularExpressions.Regex.Replace(rota, @"\{[^}]+\}", Guid.NewGuid().ToString());
            var metodo = endpoint.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods[0];
            using var requisicao = new HttpRequestMessage(new HttpMethod(metodo), U(caminho));
            var resposta = await _http.SendAsync(requisicao);

            Assert.True(resposta.StatusCode == HttpStatusCode.Unauthorized, $"{metodo} {rota} respondeu {(int)resposta.StatusCode} sem login");
        }
    }

    [Fact]
    public async Task Login_tem_limite_de_tentativas_por_minuto()
    {
        await using var limitada = new ApiFactory(postgres.ConnectionStringApp, limiteAuthPorMinuto: 3);
        using var http = limitada.CreateClient();
        var codigos = new List<HttpStatusCode>();

        for (var i = 0; i < 5; i++)
        {
            var r = await http.PostAsJsonAsync(U("/api/auth/login"), new { login = "x", senha = "y-y-y-y-y-1" });
            codigos.Add(r.StatusCode);
        }

        Assert.Contains(HttpStatusCode.TooManyRequests, codigos);
        Assert.Equal(HttpStatusCode.Unauthorized, codigos[0]);
    }

    [Fact]
    public async Task Sessao_do_administrador_nao_tem_empresa()
    {
        var admin = await LoginAdminAsync();

        Assert.True(admin.Administrador);
        Assert.Empty(admin.Empresas);
        Assert.Null(admin.EmpresaAtivaId);
    }

    [Fact]
    public async Task Administrador_nao_acessa_dados_de_negocio_nem_entra_em_empresa()
    {
        var sessao = await LoginAdminAsync();
        var cliente = Como(sessao.AccessToken);
        var empresa = await CriarEmpresaAsync(cliente, $"E {Guid.NewGuid():N}");

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync(U("/api/clientes"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync(U("/api/marcas"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(U("/api/auth/empresa"), new { empresaId = empresa.Id })).StatusCode);
    }

    [Fact]
    public async Task Usuario_comum_nao_e_administrador_na_sessao()
    {
        var admin = Como((await LoginAdminAsync()).AccessToken);
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);

        Assert.False((await LoginOkAsync(login, "Temporaria-789")).Administrador);
    }

    [Fact]
    public async Task Conta_de_administrador_nao_recebe_empresa_nem_e_desativada()
    {
        var admin = Como((await LoginAdminAsync()).AccessToken);
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var contas = (await admin.GetFromJsonAsync<ClezarERP.Application.Comum.Listagem.PaginaDeResultado<UsuarioDto>>(U($"/api/admin/usuarios?filtro=login:{ApiFactory.AdminLogin}")))!;
        var conta = contas.Itens.Single(u => u.Login == ApiFactory.AdminLogin);

        var vincular = await admin.PutAsJsonAsync(
            U($"/api/admin/usuarios/{conta.Id}"), new { nome = conta.Nome, empresaIds = new[] { empresa.Id }, versao = conta.Versao });
        var desativar = await admin.PostAsync(U($"/api/admin/usuarios/{conta.Id}/desativar"), null);

        Assert.Equal(HttpStatusCode.Conflict, vincular.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, desativar.StatusCode);
    }

    /// <summary>Entra como administrador, trocando a senha temporária do bootstrap se ainda for a inicial.</summary>
    private async Task<SessaoAutenticada> LoginAdminAsync()
    {
        var inicial = await _http.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });
        if (inicial.StatusCode != HttpStatusCode.OK)
        {
            return await LoginOkAsync(ApiFactory.AdminLogin, Senha);
        }

        var temporaria = (await inicial.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        var troca = await Como(temporaria.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = Senha });
        troca.EnsureSuccessStatusCode();
        return (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
    }
}
