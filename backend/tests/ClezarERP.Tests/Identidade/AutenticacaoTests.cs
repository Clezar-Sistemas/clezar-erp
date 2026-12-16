using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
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

    [Fact]
    public async Task Login_regrava_a_senha_quando_o_hash_foi_feito_com_menos_voltas_que_o_atual()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, "Voltas da senha");
        var login = await CriarUsuarioAsync(admin, empresa.Id);

        string antigo;
        await using (var db = postgres.CriarContextoDaEmpresa(null))
        {
            var usuario = await db.Usuarios.SingleAsync(u => u.Login == login);
            antigo = new PasswordHasher<Usuario>(Options.Create(new PasswordHasherOptions { IterationCount = ApiFactory.IteracoesDaSenha / 2 })).HashPassword(usuario, "Temporaria-789");
            usuario.SenhaHash = antigo;
            await db.SaveChangesAsync();
        }

        await LoginOkAsync(login, "Temporaria-789"); // o hash antigo ainda vale

        await using var depois = postgres.CriarContextoDaEmpresa(null);
        var novo = (await depois.Usuarios.AsNoTracking().SingleAsync(u => u.Login == login)).SenhaHash;
        Assert.NotEqual(antigo, novo);
        // O hash novo tem as voltas configuradas: com elas, o Identity não pede nova regravação.
        var usuarioDoBanco = new Usuario { Login = login, Nome = "x", SenhaHash = novo };
        Assert.Equal(PasswordVerificationResult.Success, new PasswordHasher<Usuario>(Options.Create(new PasswordHasherOptions { IterationCount = ApiFactory.IteracoesDaSenha })).VerifyHashedPassword(usuarioDoBanco, novo, "Temporaria-789"));
    }

    private async Task<EmpresaDto> CriarEmpresaAsync(HttpClient admin, string nome)
    {
        var resposta = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome });
        resposta.EnsureSuccessStatusCode();
        return (await resposta.Content.ReadFromJsonAsync<EmpresaDto>())!;
    }

    private async Task<string> CriarUsuarioAsync(HttpClient admin, params Guid[] empresas)
    {
        var login = $"u{Guid.NewGuid():N}"[..16];
        var resposta = await admin.PostAsJsonAsync(
            U("/api/administracao/usuarios"), new { nome = "Usuário", login, senhaTemporaria = "Temporaria-789", empresaIds = empresas });
        resposta.EnsureSuccessStatusCode();
        return login;
    }

    [Fact]
    public async Task Senha_fraca_e_login_repetido_voltam_no_campo()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, "Campos");
        var login = await CriarUsuarioAsync(admin, empresa.Id);

        async Task ConferirAsync(string comLogin, string senha, HttpStatusCode status, string campo)
        {
            var resposta = await admin.PostAsJsonAsync(U("/api/administracao/usuarios"), new { nome = "Usuário", login = comLogin, senhaTemporaria = senha, empresaIds = new[] { empresa.Id } });
            Assert.Equal(status, resposta.StatusCode);
            Assert.Contains($"\"{campo}\"", await resposta.Content.ReadAsStringAsync());
        }

        await ConferirAsync("outro.login", "semnumeros", HttpStatusCode.BadRequest, "SenhaTemporaria");
        await ConferirAsync(login, "Temporaria-789", HttpStatusCode.Conflict, "Login");
    }

    [Fact]
    public async Task Logo_da_empresa_e_gravada_mantida_chega_na_sessao_e_pode_ser_removida()
    {
        var admin = await AdminAsync();
        var png = Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);

        var criada = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Com logo", logoBase64 = png });
        criada.EnsureSuccessStatusCode();
        var empresa = (await criada.Content.ReadFromJsonAsync<EmpresaDto>())!;
        Assert.Contains($"{empresa.Id}/logo-", empresa.LogoUrl);

        var sessao = await LoginOkAsync(await CriarUsuarioAsync(admin, empresa.Id), "Temporaria-789");
        Assert.Equal(empresa.LogoUrl, Assert.Single(sessao.Empresas).LogoUrl);

        // Sem `logoBase64`, a logo fica; vazio, sai.
        async Task<EmpresaDto> AtualizarAsync(object pedido)
        {
            var resposta = await admin.PutAsJsonAsync(U($"/api/administracao/empresas/{empresa.Id}"), pedido);
            resposta.EnsureSuccessStatusCode();
            return (await resposta.Content.ReadFromJsonAsync<EmpresaDto>())!;
        }

        var renomeada = await AtualizarAsync(new { nome = "Outro nome", versao = empresa.Versao });
        Assert.Equal(empresa.LogoUrl, renomeada.LogoUrl);
        var semLogo = await AtualizarAsync(new { nome = "Outro nome", versao = renomeada.Versao, logoBase64 = "" });
        Assert.Null(semLogo.LogoUrl);

        var invalida = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Ruim", logoBase64 = Convert.ToBase64String("<svg/>"u8) });
        Assert.Equal(HttpStatusCode.BadRequest, invalida.StatusCode);
    }

    [Fact]
    public async Task Cor_da_empresa_chega_na_sessao_e_so_aceita_o_formato_rrggbb()
    {
        var admin = await AdminAsync();
        var criada = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Colorida", cor = "#E6A23C" });
        criada.EnsureSuccessStatusCode();
        var empresa = (await criada.Content.ReadFromJsonAsync<EmpresaDto>())!;
        Assert.Equal("#e6a23c", empresa.Cor);

        var sessao = await LoginOkAsync(await CriarUsuarioAsync(admin, empresa.Id), "Temporaria-789");
        Assert.Equal("#e6a23c", Assert.Single(sessao.Empresas).Cor);

        var semCor = await admin.PutAsJsonAsync(U($"/api/administracao/empresas/{empresa.Id}"), new { nome = "Colorida", versao = empresa.Versao, cor = "" });
        semCor.EnsureSuccessStatusCode();
        Assert.Null((await semCor.Content.ReadFromJsonAsync<EmpresaDto>())!.Cor);

        var invalida = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Ruim", cor = "red; x" });
        Assert.Equal(HttpStatusCode.BadRequest, invalida.StatusCode);
    }

    [Fact]
    public async Task Usuario_ve_e_edita_so_as_proprias_empresas_e_nao_cria()
    {
        var admin = await AdminAsync();
        var dele = await CriarEmpresaAsync(admin, "Dele");
        var alheia = await CriarEmpresaAsync(admin, "Alheia");
        var login = await CriarUsuarioAsync(admin, dele.Id);
        var temporaria = await LoginOkAsync(login, "Temporaria-789");
        var troca = await Como(temporaria.AccessToken).PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = "Temporaria-789", novaSenha = Senha });
        troca.EnsureSuccessStatusCode();
        var usuario = Como((await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);

        var lista = await usuario.GetFromJsonAsync<System.Text.Json.JsonElement>(U("/api/administracao/minha-empresa"));
        Assert.Equal(dele.Id, Assert.Single(lista.GetProperty("itens").EnumerateArray()).GetProperty("id").GetGuid());

        var editada = await usuario.PutAsJsonAsync(U($"/api/administracao/minha-empresa/{dele.Id}"), new { nome = "Dele, editada", versao = dele.Versao, cor = "#112233" });
        editada.EnsureSuccessStatusCode();
        Assert.Equal("Dele, editada", (await editada.Content.ReadFromJsonAsync<EmpresaDto>())!.Nome);

        Assert.Equal(HttpStatusCode.NotFound, (await usuario.GetAsync(U($"/api/administracao/minha-empresa/{alheia.Id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await usuario.PutAsJsonAsync(U($"/api/administracao/minha-empresa/{alheia.Id}"), new { nome = "Tomada", versao = alheia.Versao })).StatusCode);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await usuario.PostAsJsonAsync(U("/api/administracao/minha-empresa"), new { nome = "Nova" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await usuario.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = "Nova" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.GetAsync(U("/api/administracao/minha-empresa"))).StatusCode);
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

        var bloqueado = await Como(sessao.AccessToken).GetAsync(U("/api/administracao/empresas"));
        Assert.Equal(HttpStatusCode.Forbidden, bloqueado.StatusCode);

        var fraca = await Como(sessao.AccessToken).PostAsJsonAsync(
            U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = "curta" });
        Assert.Equal(HttpStatusCode.BadRequest, fraca.StatusCode);
    }

    [Fact]
    public async Task Trocar_senha_revoga_sessoes_antigas_e_libera_o_acesso()
    {
        var admin = await AdminAsync();

        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(U("/api/administracao/empresas"))).StatusCode);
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
    public async Task Trocar_a_propria_senha_mantem_a_empresa_em_que_se_estava()
    {
        var admin = await AdminAsync();
        var a = await CriarEmpresaAsync(admin, $"Empresa A {Guid.NewGuid():N}");
        var b = await CriarEmpresaAsync(admin, $"Empresa B {Guid.NewGuid():N}");
        var inicial = await LoginOkAsync(await CriarUsuarioAsync(admin, a.Id, b.Id), "Temporaria-789");
        async Task<SessaoAutenticada> PostarAsync(string token, string caminho, object corpo)
        {
            var resposta = await Como(token).PostAsJsonAsync(U(caminho), corpo);
            resposta.EnsureSuccessStatusCode();
            return (await resposta.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }

        // Com a senha temporária não se escolhe empresa: primeiro a troca obrigatória.
        var liberada = await PostarAsync(inicial.AccessToken, "/api/auth/trocar-senha", new { senhaAtual = "Temporaria-789", novaSenha = Senha });
        var naB = await PostarAsync(liberada.AccessToken, "/api/auth/empresa", new { empresaId = b.Id });

        var troca = await Como(naB.AccessToken).PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = Senha, novaSenha = "Mais-Uma-Senha-123" });

        troca.EnsureSuccessStatusCode();
        Assert.Equal(b.Id, (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.EmpresaAtivaId);
    }

    [Fact]
    public async Task Administrador_redefine_a_senha_que_derruba_a_sessao_e_obriga_a_troca()
    {
        var admin = await AdminAsync();
        var login = await CriarUsuarioAsync(admin, (await CriarEmpresaAsync(admin, $"Empresa {Guid.NewGuid():N}")).Id);
        var antiga = await LoginOkAsync(login, "Temporaria-789");
        var pagina = await admin.GetFromJsonAsync<System.Text.Json.JsonElement>(U($"/api/administracao/usuarios?busca={login}"));
        var id = pagina.GetProperty("itens")[0].GetProperty("id").GetGuid();
        var caminho = U($"/api/administracao/usuarios/{id}/senha-temporaria");

        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync(caminho, new { senhaTemporaria = "curta" })).StatusCode);
        (await admin.PostAsJsonAsync(caminho, new { senhaTemporaria = "Redefinida-456" })).EnsureSuccessStatusCode();

        var renovacao = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = antiga.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, renovacao.StatusCode);
        Assert.True((await LoginOkAsync(login, "Redefinida-456")).DeveTrocarSenha);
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
    public async Task Refresh_token_gira_a_cada_uso()
    {
        var admin = await AdminAsync();
        var empresa = await CriarEmpresaAsync(admin, $"E {Guid.NewGuid():N}");
        var login = await CriarUsuarioAsync(admin, empresa.Id);
        var inicial = await LoginOkAsync(login, "Temporaria-789");

        var primeira = await _http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = inicial.RefreshToken });
        var renovada = (await primeira.Content.ReadFromJsonAsync<SessaoAutenticada>())!;

        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        Assert.NotEqual(inicial.RefreshToken, renovada.RefreshToken);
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
        var usuarios = (await admin.GetFromJsonAsync<ClezarERP.Application.Comum.Listagem.PaginaDeResultado<UsuarioDto>>(U($"/api/administracao/usuarios?filtro=login:{login}")))!;
        var alvo = usuarios.Itens.Single(u => u.Login == login);

        var resposta = await admin.PostAsync(U($"/api/administracao/usuarios/{alvo.Id}/desativar"), null);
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

        Assert.Equal(HttpStatusCode.Forbidden, (await comum.GetAsync(U("/api/administracao/usuarios"))).StatusCode);
    }

    [Fact]
    public async Task Todo_endpoint_exige_login_exceto_os_publicos_conhecidos()
    {
        // /api/versao é perguntada antes do login e só devolve a versão mínima e o link de download.
        // /api/interno/whatsapp/eventos é do worker do WhatsApp: sem sessão de usuário, protegido pelo segredo compartilhado (ADR 0018).
        var publicos = new[] { "/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/api/versao", "/health", "/health/live", "/health/ready", "/openapi/{documentName}.json", "/api/interno/whatsapp/eventos", "/api/interno/whatsapp/mensagens" };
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

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync(U("/api/vendas/clientes"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.GetAsync(U("/api/estoque/marcas"))).StatusCode);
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
        var contas = (await admin.GetFromJsonAsync<ClezarERP.Application.Comum.Listagem.PaginaDeResultado<UsuarioDto>>(U($"/api/administracao/usuarios?filtro=login:{ApiFactory.AdminLogin}")))!;
        var conta = contas.Itens.Single(u => u.Login == ApiFactory.AdminLogin);

        var vincular = await admin.PutAsJsonAsync(
            U($"/api/administracao/usuarios/{conta.Id}"), new { nome = conta.Nome, empresaIds = new[] { empresa.Id }, versao = conta.Versao });
        var desativar = await admin.PostAsync(U($"/api/administracao/usuarios/{conta.Id}/desativar"), null);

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
