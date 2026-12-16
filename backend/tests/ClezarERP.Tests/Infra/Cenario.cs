using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Application.Identidade.Auth;

namespace ClezarERP.Tests.Infra;

/// <summary>Monta o que os testes de API precisam: administrador, empresas e usuários já prontos para uso.</summary>
public sealed class Cenario(ApiFactory api)
{
    public const string SenhaDefinitiva = "Outra-Senha-456";

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    public HttpClient Autenticado(string accessToken)
    {
        var cliente = api.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return cliente;
    }

    /// <summary>Administrador global com a senha definitiva (o bootstrap exige a troca no primeiro login).</summary>
    public async Task<HttpClient> AdminAsync()
    {
        using var anonimo = api.CreateClient();
        var inicial = await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });
        if (inicial.StatusCode == HttpStatusCode.OK)
        {
            var temporaria = (await inicial.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
            using var temp = Autenticado(temporaria.AccessToken);
            var troca = await temp.PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = SenhaDefinitiva });
            troca.EnsureSuccessStatusCode();
            return Autenticado((await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);
        }

        var definitiva = await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = SenhaDefinitiva });
        definitiva.EnsureSuccessStatusCode();
        return Autenticado((await definitiva.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);
    }

    public async Task<Guid> CriarEmpresaAsync(HttpClient admin, string? nome = null)
    {
        var resposta = await admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome = nome ?? $"Empresa {Guid.NewGuid():N}" });
        resposta.EnsureSuccessStatusCode();
        return (await resposta.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    /// <summary>Cria um usuário nas empresas dadas, troca a senha temporária e devolve o cliente já logado na primeira empresa.</summary>
    public async Task<HttpClient> UsuarioAsync(HttpClient admin, params Guid[] empresas)
    {
        var login = $"u{Guid.NewGuid():N}"[..16];
        const string temporaria = "Temporaria-789";
        (await admin.PostAsJsonAsync(U("/api/administracao/usuarios"), new { nome = "Usuária", login, senhaTemporaria = temporaria, empresaIds = empresas })).EnsureSuccessStatusCode();

        using var anonimo = api.CreateClient();
        var entrada = (await (await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = temporaria })).Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        using var temp = Autenticado(entrada.AccessToken);
        var troca = await temp.PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = temporaria, novaSenha = SenhaDefinitiva });
        troca.EnsureSuccessStatusCode();
        var sessao = (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!;

        if (sessao.EmpresaAtivaId is null)
        {
            using var semEmpresa = Autenticado(sessao.AccessToken);
            var escolha = await semEmpresa.PostAsJsonAsync(U("/api/auth/empresa"), new { empresaId = empresas[0] });
            escolha.EnsureSuccessStatusCode();
            sessao = (await escolha.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }

        return Autenticado(sessao.AccessToken);
    }

    /// <summary>Usuário com duas empresas, ainda sem empresa ativa (token sem empresa).</summary>
    public async Task<HttpClient> UsuarioSemEmpresaAtivaAsync(HttpClient admin, Guid a, Guid b)
    {
        var login = $"u{Guid.NewGuid():N}"[..16];
        const string temporaria = "Temporaria-789";
        (await admin.PostAsJsonAsync(U("/api/administracao/usuarios"), new { nome = "Usuária", login, senhaTemporaria = temporaria, empresaIds = new[] { a, b } })).EnsureSuccessStatusCode();
        using var anonimo = api.CreateClient();
        var entrada = (await (await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login, senha = temporaria })).Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        using var temp = Autenticado(entrada.AccessToken);
        var troca = await temp.PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = temporaria, novaSenha = SenhaDefinitiva });
        return Autenticado((await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!.AccessToken);
    }
}
