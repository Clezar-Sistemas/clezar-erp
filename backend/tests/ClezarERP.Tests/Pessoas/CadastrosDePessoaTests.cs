using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Pessoas;

/// <summary>
/// Revendedor e fornecedor são cadastros de pessoa com as mesmas regras de cliente (documento único por empresa, versão para
/// editar, desativar em vez de excluir, isolamento entre empresas). As regras comuns já são cobertas a fundo em
/// <see cref="ClientesApiTests"/>; aqui cada cadastro prova só que a sua rota as aplica.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class CadastrosDePessoaTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static object Dados(string nome, string? documento = null, string? telefone = null, uint? versao = null) => new
    {
        nome,
        documento,
        telefone,
        email = "CONTATO@Exemplo.com",
        cep = "80010-000",
        logradouro = "Rua das Flores",
        numero = "10",
        complemento = (string?)null,
        bairro = "Centro",
        cidade = "Curitiba",
        uf = "pr",
        latitude = (double?)null,
        longitude = (double?)null,
        observacao = (string?)null,
        versao,
    };

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<JsonElement> CriarAsync(HttpClient cliente, string rota, object dados)
    {
        var r = await cliente.PostAsJsonAsync(U($"/api/{rota}"), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static async Task<List<string>> NomesAsync(HttpClient cliente, string rota, string consulta)
    {
        var pagina = await cliente.GetFromJsonAsync<JsonElement>(U($"/api/{rota}?{consulta}"));
        return [.. pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()!)];
    }

    [Theory]
    [InlineData("fichas/revendedores")]
    [InlineData("compras/fornecedores")]
    public async Task Cria_normaliza_valida_e_atualiza_com_a_versao_certa(string rota)
    {
        var r = await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados("Cadastro Um", documento: "529.982.247-25", telefone: "(41) 99999-8888"));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.NotNull(r.Headers.Location);
        var criado = await CorpoAsync(r);
        Assert.Equal("52998224725", criado.GetProperty("documento").GetString());
        Assert.Equal("41999998888", criado.GetProperty("telefone").GetString());
        Assert.Equal("PR", criado.GetProperty("uf").GetString());
        Assert.Equal("contato@exemplo.com", criado.GetProperty("email").GetString());
        Assert.True(criado.GetProperty("ativo").GetBoolean());
        Assert.False(criado.TryGetProperty("ehRevendedora", out _)); // marca de revendedora é coisa do passado: não é cliente

        var invalido = await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados("Documento ruim", documento: "11111111111"));
        Assert.Equal(HttpStatusCode.BadRequest, invalido.StatusCode);
        Assert.Contains("CPF ou CNPJ inválido.", await invalido.Content.ReadAsStringAsync(), StringComparison.Ordinal);

        var id = criado.GetProperty("id").GetGuid();
        var v1 = (uint)criado.GetProperty("versao").GetInt64();
        var ok = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Cadastro Um editado", versao: v1));
        var velha = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Outra edição", versao: v1));
        var ausente = await _ana.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Sem versão"));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, ausente.StatusCode);
    }

    [Theory]
    [InlineData("fichas/revendedores")]
    [InlineData("compras/fornecedores")]
    public async Task Documento_e_unico_por_empresa_e_a_outra_empresa_aceita(string rota)
    {
        await CriarAsync(_ana, rota, Dados("Primeiro", documento: "52998224725"));

        var repetido = await _ana.PostAsJsonAsync(U($"/api/{rota}"), Dados("Segundo", documento: "529.982.247-25"));
        Assert.Equal(HttpStatusCode.Conflict, repetido.StatusCode);
        Assert.True((await CorpoAsync(repetido)).GetProperty("errors").TryGetProperty("documento", out _));

        await CriarAsync(_bia, rota, Dados("Da outra empresa", documento: "52998224725"));
        await CriarAsync(_ana, rota, Dados("Sem documento 1"));
        await CriarAsync(_ana, rota, Dados("Sem documento 2"));
    }

    [Theory]
    [InlineData("fichas/revendedores")]
    [InlineData("compras/fornecedores")]
    public async Task Desativar_reativar_busca_e_ordem_padrao_da_lista(string rota)
    {
        var marca = $"Zeta{Guid.NewGuid():N}"[..10];
        var primeiro = await CriarAsync(_ana, rota, Dados($"{marca} 1"));
        await CriarAsync(_ana, rota, Dados($"{marca} 2"));
        var id = primeiro.GetProperty("id").GetGuid();

        // Ordem padrão: alfabética (só o cliente lista pelo que mudou por último).
        Assert.Equal([$"{marca} 1", $"{marca} 2"], await NomesAsync(_ana, rota, $"busca={marca}"));

        (await _ana.PostAsync(U($"/api/{rota}/{id}/desativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal([$"{marca} 2"], await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:true"));
        Assert.Equal([$"{marca} 1"], await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:false"));

        (await _ana.PostAsync(U($"/api/{rota}/{id}/reativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal(2, (await NomesAsync(_ana, rota, $"busca={marca}&filtro=ativo:true")).Count);
    }

    [Theory]
    [InlineData("fichas/revendedores")]
    [InlineData("compras/fornecedores")]
    public async Task Uma_empresa_nao_ve_nem_altera_o_cadastro_da_outra_e_sem_empresa_o_acesso_e_negado(string rota)
    {
        var marca = $"Sigilo{Guid.NewGuid():N}"[..10];
        var criado = await CriarAsync(_ana, rota, Dados($"{marca} da A"));
        var id = criado.GetProperty("id").GetGuid();
        var versao = (uint)criado.GetProperty("versao").GetInt64();

        Assert.Empty(await NomesAsync(_bia, rota, $"busca={marca}"));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/{rota}/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PutAsJsonAsync(U($"/api/{rota}/{id}"), Dados("Invasão", versao: versao))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/{rota}/{id}/desativar"), null)).StatusCode);
        Assert.Single(await NomesAsync(_ana, rota, $"busca={marca}"));

        var a = await _cenario.CriarEmpresaAsync(_admin);
        var b = await _cenario.CriarEmpresaAsync(_admin);
        using var semEmpresa = await _cenario.UsuarioSemEmpresaAtivaAsync(_admin, a, b);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U($"/api/{rota}"))).StatusCode);
    }
}
