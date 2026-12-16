using System.Net;
using System.Net.Http.Json;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Infra.Services.Identidade;
using ClezarERP.Tests.Infra;
using Microsoft.Extensions.DependencyInjection;

namespace ClezarERP.Tests.Identidade;

/// <summary>A rotação do refresh token: a repetição logo depois (resposta perdida) é tolerada; o reuso tardio derruba a sessão.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class RenovacaoDeSessaoTests(PostgresFixture postgres)
{
    private const string Temporaria = "Temporaria-789";

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private sealed class RelogioDeTeste : TimeProvider
    {
        private TimeSpan _adiantado = TimeSpan.Zero;

        public void Avancar(TimeSpan tempo) => _adiantado += tempo;

        public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + _adiantado;
    }

    private async Task<(ApiFactory Api, RelogioDeTeste Relogio, HttpClient Http, SessaoAutenticada Sessao)> PrepararAsync()
    {
        var relogio = new RelogioDeTeste();
        var api = new ApiFactory(postgres.ConnectionStringApp, servicos: s => s.AddSingleton<TimeProvider>(relogio));
        var cenario = new Cenario(api);
        using var admin = await cenario.AdminAsync();
        var empresa = await cenario.CriarEmpresaAsync(admin);
        var login = $"u{Guid.NewGuid():N}"[..16];
        (await admin.PostAsJsonAsync(U("/api/administracao/usuarios"), new { nome = "Usuária", login, senhaTemporaria = Temporaria, empresaIds = new[] { empresa } })).EnsureSuccessStatusCode();
        var http = api.CreateClient();
        var resposta = await http.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = Temporaria });
        resposta.EnsureSuccessStatusCode();
        return (api, relogio, http, (await resposta.Content.ReadFromJsonAsync<SessaoAutenticada>())!);
    }

    private static Task<HttpResponseMessage> RenovarAsync(HttpClient http, string refresh) =>
        http.PostAsJsonAsync(U("/api/auth/refresh"), new { refreshToken = refresh });

    [Fact]
    public async Task Repeticao_do_refresh_dentro_da_janela_emite_nova_sessao_sem_derrubar_a_familia()
    {
        var (api, _, http, inicial) = await PrepararAsync();
        await using var _ = api;
        using var __ = http;

        var primeira = (await (await RenovarAsync(http, inicial.RefreshToken)).Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        var repeticao = await RenovarAsync(http, inicial.RefreshToken);

        Assert.Equal(HttpStatusCode.OK, repeticao.StatusCode);
        var segunda = (await repeticao.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        Assert.NotEqual(primeira.RefreshToken, segunda.RefreshToken);
        // As duas cabeças da sessão continuam valendo.
        Assert.Equal(HttpStatusCode.OK, (await RenovarAsync(http, primeira.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await RenovarAsync(http, segunda.RefreshToken)).StatusCode);
    }

    [Fact]
    public async Task Reuso_depois_da_janela_derruba_a_sessao_inteira()
    {
        var (api, relogio, http, inicial) = await PrepararAsync();
        await using var _ = api;
        using var __ = http;

        var renovada = (await (await RenovarAsync(http, inicial.RefreshToken)).Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        relogio.Avancar(AuthService.JanelaDeToleranciaDoRefresh + TimeSpan.FromSeconds(5));

        Assert.Equal(HttpStatusCode.Unauthorized, (await RenovarAsync(http, inicial.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await RenovarAsync(http, renovada.RefreshToken)).StatusCode);
    }

    [Fact]
    public async Task Token_revogado_pelo_logout_nao_tem_tolerancia()
    {
        var (api, _, http, inicial) = await PrepararAsync();
        await using var _ = api;
        using var __ = http;

        await http.PostAsJsonAsync(U("/api/auth/logout"), new { refreshToken = inicial.RefreshToken });

        Assert.Equal(HttpStatusCode.Unauthorized, (await RenovarAsync(http, inicial.RefreshToken)).StatusCode);
    }

    [Fact]
    public async Task Token_trocado_antes_do_logout_tambem_nao_volta()
    {
        var (api, _, http, inicial) = await PrepararAsync();
        await using var _ = api;
        using var __ = http;

        var renovada = (await (await RenovarAsync(http, inicial.RefreshToken)).Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        await http.PostAsJsonAsync(U("/api/auth/logout"), new { refreshToken = renovada.RefreshToken });

        // A família foi revogada: o token antigo (trocado há instantes) não ressuscita a sessão.
        Assert.Equal(HttpStatusCode.Unauthorized, (await RenovarAsync(http, inicial.RefreshToken)).StatusCode);
    }
}
