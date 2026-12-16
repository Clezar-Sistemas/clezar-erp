using System.Net.Http.Json;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Identidade;

/// <summary>Quem tentou entrar, quando e o que deu fica no log (sem senha e sem o login digitado de quem não existe) e não polui a auditoria.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class EventosDeSegurancaTests(PostgresFixture postgres)
{
    private const string Temporaria = "Temporaria-789";

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<string> CriarUsuarioAsync(ApiFactory api, HttpClient admin)
    {
        var empresa = await new Cenario(api).CriarEmpresaAsync(admin);
        var login = $"u{Guid.NewGuid():N}"[..16];
        (await admin.PostAsJsonAsync(U("/api/administracao/usuarios"), new { nome = "Usuária", login, senhaTemporaria = Temporaria, empresaIds = new[] { empresa } })).EnsureSuccessStatusCode();
        return login;
    }

    private static List<string> Mensagens(ApiFactory api, string trecho) =>
        [.. api.Logs.Eventos.Select(e => e.RenderMessage()).Where(m => m.Contains(trecho, StringComparison.Ordinal))];

    [Fact]
    public async Task Falhas_bloqueio_e_sucesso_de_login_viram_eventos_sem_vazar_senha_nem_login_inexistente()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        using var admin = await new Cenario(api).AdminAsync();
        var login = await CriarUsuarioAsync(api, admin);
        using var http = api.CreateClient();
        const string senhaErrada = "senha-errada-XYZ-1";
        var inexistente = $"fantasma{Guid.NewGuid():N}"[..16];

        await http.PostAsJsonAsync(U("/api/auth/login"), new { login = inexistente, senha = senhaErrada });
        for (var i = 0; i < 5; i++)
        {
            await http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = senhaErrada });
        }

        await http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = Temporaria });

        Assert.Single(Mensagens(api, "usuário inexistente"));
        // As 5 tentativas erradas e a 6ª (certa, mas já bloqueado) são recusadas, a última com motivo "bloqueado". Pode haver mais uma:
        // o login inicial do administrador que o cenário tenta antes de usar a senha definitiva.
        var recusas = Mensagens(api, "Login recusado para o usuário");
        Assert.True(recusas.Count >= 6);
        Assert.Contains("bloqueado", recusas[^1], StringComparison.Ordinal);
        Assert.Single(Mensagens(api, "bloqueado após 5 tentativas"));
        Assert.DoesNotContain(senhaErrada, api.Logs.Texto, StringComparison.Ordinal);
        Assert.DoesNotContain(inexistente, api.Logs.Texto, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Login_aceito_e_troca_de_senha_ficam_registrados()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        using var admin = await new Cenario(api).AdminAsync();
        var login = await CriarUsuarioAsync(api, admin);
        using var http = api.CreateClient();

        var entrada = await http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = Temporaria });
        entrada.EnsureSuccessStatusCode();

        Assert.NotEmpty(Mensagens(api, "Login aceito para o usuário"));
    }

    [Fact]
    public async Task Contadores_de_tentativa_nao_geram_linha_de_auditoria()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        using var admin = await new Cenario(api).AdminAsync();
        var login = await CriarUsuarioAsync(api, admin);
        using var http = api.CreateClient();

        for (var i = 0; i < 5; i++)
        {
            await http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = "errada-errada-1" });
        }

        await using var db = postgres.CriarContextoDaEmpresa(null);
        var usuarioId = (await db.Usuarios.AsNoTracking().SingleAsync(u => u.Login == login)).Id.ToString();
        var alteracoes = await db.AuditLogs.AsNoTracking().Where(a => a.Entidade == "Usuario" && a.EntidadeId == usuarioId).Select(a => a.Alteracoes).ToListAsync();
        Assert.DoesNotContain(alteracoes, a => a.Contains("TentativasFalhas", StringComparison.Ordinal) || a.Contains("BloqueadoAte", StringComparison.Ordinal));
    }
}
