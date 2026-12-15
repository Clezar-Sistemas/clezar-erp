using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

/// <summary>
/// Marca e coleção são cadastros com nome e as mesmas regras (nome único por empresa sem diferenciar maiúsculas, versão
/// para editar, desativar em vez de excluir, isolamento entre empresas). Cada cadastro prova aqui que a sua rota as aplica.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class CadastrosComNomeTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private Cenario _cenario = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        _cenario = new Cenario(_api);
        _admin = await _cenario.AdminAsync();
        var empresaA = await _cenario.CriarEmpresaAsync(_admin);
        var empresaB = await _cenario.CriarEmpresaAsync(_admin);
        _ana = await _cenario.UsuarioAsync(_admin, empresaA);
        _bia = await _cenario.UsuarioAsync(_admin, empresaB);
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static object Dados(string nome, uint? versao = null) => new { nome, versao };

    private static string NomeUnico(string prefixo) => $"{prefixo}{Guid.NewGuid():N}"[..14];

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<JsonElement> CriarAsync(HttpClient cliente, string rota, string nome)
    {
        var r = await cliente.PostAsJsonAsync(U($"/api/{rota}"), Dados(nome));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static async Task<List<string>> NomesAsync(HttpClient cliente, string rota, string consulta)
    {
        var pagina = await cliente.GetFromJsonAsync<JsonElement>(U($"/api/{rota}?{consulta}"));
        return [.. pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()!)];
    }

    [Theory]
    [InlineData("estoque/marcas")]
    [InlineData("estoque/colecoes")]
    [InlineData("estoque/composicoes")]
    public async Task Cria_valida_e_atualiza_com_a_versao_certa(string rota)
    {
        var nome = NomeUnico("Cria");
        var r = await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados($"  {nome}  "));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.NotNull(r.Headers.Location);
        var criado = await CorpoAsync(r);
        Assert.Equal(nome, criado.GetProperty("nome").GetString());
        Assert.True(criado.GetProperty("ativo").GetBoolean());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados(" "))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados(new string('x', 101)))).StatusCode);

        var id = criado.GetProperty("id").GetGuid();
        var v1 = (uint)criado.GetProperty("versao").GetInt64();
        var ok = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados($"{nome} editado", v1));
        var velha = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Outra edição", v1));
        var ausente = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Sem versão"));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, ausente.StatusCode);
    }

    [Theory]
    [InlineData("estoque/marcas")]
    [InlineData("estoque/colecoes")]
    [InlineData("estoque/composicoes")]
    public async Task Nome_e_unico_por_empresa_sem_diferenciar_maiusculas_e_a_outra_empresa_aceita(string rota)
    {
        var nome = NomeUnico("Unica");
        var primeiro = await CriarAsync(_ana, rota, nome);

        var repetido = await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados(nome.ToUpperInvariant()));
        Assert.Equal(HttpStatusCode.Conflict, repetido.StatusCode);
        Assert.True((await CorpoAsync(repetido)).GetProperty("errors").TryGetProperty("nome", out _));

        // Renomear para o nome de outro registro também é recusado; manter o próprio nome (outra caixa) não.
        var outro = await CriarAsync(_ana, rota, $"{nome} 2");
        var conflito = await _ana.PutAsJsonAsync(U($"/api/{rota}/{outro.GetProperty("id").GetGuid()}"), Dados(nome, (uint)outro.GetProperty("versao").GetInt64()));
        Assert.Equal(HttpStatusCode.Conflict, conflito.StatusCode);
        var mesmoRegistro = await _ana.PutAsJsonAsync(U($"/api/{rota}/{primeiro.GetProperty("id").GetGuid()}"), Dados(nome.ToUpperInvariant(), (uint)primeiro.GetProperty("versao").GetInt64()));
        Assert.Equal(HttpStatusCode.OK, mesmoRegistro.StatusCode);

        await CriarAsync(_bia, rota, nome);
    }

    [Theory]
    [InlineData("estoque/marcas")]
    [InlineData("estoque/colecoes")]
    [InlineData("estoque/composicoes")]
    public async Task Desativar_reativar_busca_e_ordem_padrao_da_lista(string rota)
    {
        var marca = NomeUnico("Zeta");
        var primeiro = await CriarAsync(_ana, rota, $"{marca} 1");
        await CriarAsync(_ana, rota, $"{marca} 2");
        var id = primeiro.GetProperty("id").GetGuid();

        // Ordem padrão: alfabética, e não pela data (o 2 é o mais novo e viria primeiro se fosse por data).
        Assert.Equal([$"{marca} 1", $"{marca} 2"], await NomesAsync(_ana, rota, $"busca={marca}"));
        Assert.Equal([$"{marca} 2", $"{marca} 1"], await NomesAsync(_ana, rota, $"busca={marca}&ordenar=nome:desc"));

        (await _ana.PostAsync(U($"/api/{rota}/{id}/desativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal([$"{marca} 2"], await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:true"));
        Assert.Equal([$"{marca} 1"], await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:false"));

        (await _ana.PostAsync(U($"/api/{rota}/{id}/reativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal(2, (await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:true")).Count);
    }

    [Theory]
    [InlineData("estoque/marcas")]
    [InlineData("estoque/colecoes")]
    [InlineData("estoque/composicoes")]
    public async Task Uma_empresa_nao_ve_nem_altera_o_cadastro_da_outra_e_sem_empresa_o_acesso_e_negado(string rota)
    {
        var marca = NomeUnico("Sigilo");
        var criado = await CriarAsync(_ana, rota, $"{marca} da A");
        var id = criado.GetProperty("id").GetGuid();
        var versao = (uint)criado.GetProperty("versao").GetInt64();

        Assert.Empty(await NomesAsync(_bia, rota, $"busca={marca}"));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/{rota}/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Invasão", versao))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/{rota}/{id}/desativar"), null)).StatusCode);
        Assert.Single(await NomesAsync(_ana, rota, $"busca={marca}"));

        var a = await _cenario.CriarEmpresaAsync(_admin);
        var b = await _cenario.CriarEmpresaAsync(_admin);
        using var semEmpresa = await _cenario.UsuarioSemEmpresaAtivaAsync(_admin, a, b);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U($"/api/{rota}"))).StatusCode);
    }
}
