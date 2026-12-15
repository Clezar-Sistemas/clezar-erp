using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>
/// Categorias financeiras, em árvore. As regras da árvore (ciclo, profundidade, nome entre irmãs, caminho) são as mesmas da categoria
/// de produto, que vêm da base comum; aqui se prova que a financeira as aplica e que a natureza (receita ou despesa) é da raiz.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class CategoriasFinanceirasTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string Rota = "/api/financeiro/categorias-financeiras";

    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        var empresaA = await cenario.CriarEmpresaAsync(_admin);
        var empresaB = await cenario.CriarEmpresaAsync(_admin);
        _ana = await cenario.UsuarioAsync(_admin, empresaA);
        _bia = await cenario.UsuarioAsync(_admin, empresaB);
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static string Nome(string prefixo) => $"{prefixo}{Guid.NewGuid():N}"[..16];

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static object Dados(string nome, string natureza = "Despesa", Guid? pai = null, uint? versao = null) => new { nome, natureza, parentId = pai, versao };

    private static async Task<JsonElement> CriarAsync(HttpClient c, string nome, string natureza = "Despesa", Guid? pai = null)
    {
        var r = await c.PostAsJsonAsync(U(Rota), Dados(nome, natureza, pai));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static Guid Id(JsonElement e) => e.GetProperty("id").GetGuid();

    private static uint Versao(JsonElement e) => (uint)e.GetProperty("versao").GetInt64();

    private async Task<JsonElement> ObterAsync(HttpClient c, Guid id) => await CorpoAsync(await c.GetAsync(U($"{Rota}/{id}")));

    [Fact]
    public async Task Subcategoria_herda_a_natureza_da_de_cima_e_tem_caminho_e_nivel()
    {
        var raiz = await CriarAsync(_ana, Nome("Pessoal"), "Despesa");

        // A natureza que vier na subcategoria é ignorada: vale a da categoria de cima.
        var filha = await CriarAsync(_ana, Nome("Salarios"), "Receita", Id(raiz));
        Assert.Equal("Despesa", filha.GetProperty("natureza").GetString());
        Assert.Equal(Id(raiz), filha.GetProperty("parentId").GetGuid());
        Assert.Equal($"{raiz.GetProperty("nome").GetString()} › {filha.GetProperty("nome").GetString()}", filha.GetProperty("caminho").GetString());

        var arvore = await _ana.GetFromJsonAsync<JsonElement>(U($"{Rota}/arvore"));
        var linha = arvore.EnumerateArray().Single(c => c.GetProperty("id").GetGuid() == Id(filha));
        Assert.Equal(2, linha.GetProperty("nivel").GetInt32());
        Assert.Equal("Despesa", linha.GetProperty("natureza").GetString());
    }

    [Fact]
    public async Task Mudar_a_natureza_da_raiz_muda_a_de_tudo_que_esta_abaixo()
    {
        var raiz = await CriarAsync(_ana, Nome("Raiz"), "Despesa");
        var filha = await CriarAsync(_ana, Nome("Filha"), pai: Id(raiz));
        var neta = await CriarAsync(_ana, Nome("Neta"), pai: Id(filha));

        var r = await _ana.PutAsJsonAsync(U($"{Rota}/{Id(raiz)}"), Dados(raiz.GetProperty("nome").GetString()!, "Receita", null, Versao(raiz)));
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);

        Assert.Equal("Receita", (await ObterAsync(_ana, Id(filha))).GetProperty("natureza").GetString());
        Assert.Equal("Receita", (await ObterAsync(_ana, Id(neta))).GetProperty("natureza").GetString());
    }

    [Fact]
    public async Task Mover_uma_categoria_para_dentro_de_outra_leva_a_natureza_de_quem_recebe_e_de_tudo_abaixo()
    {
        var receitas = await CriarAsync(_ana, Nome("Receitas"), "Receita");
        var despesas = await CriarAsync(_ana, Nome("Despesas"), "Despesa");
        var frete = await CriarAsync(_ana, Nome("Frete"), "Despesa", Id(despesas));
        var transportadora = await CriarAsync(_ana, Nome("Transp"), pai: Id(frete));

        var r = await _ana.PutAsJsonAsync(U($"{Rota}/{Id(frete)}"), Dados(frete.GetProperty("nome").GetString()!, "Despesa", Id(receitas), Versao(frete)));
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("Receita", (await CorpoAsync(r)).GetProperty("natureza").GetString());
        Assert.Equal("Receita", (await ObterAsync(_ana, Id(transportadora))).GetProperty("natureza").GetString());
    }

    [Fact]
    public async Task Nome_nao_se_repete_entre_irmas_mas_vale_em_outro_ramo()
    {
        var a = await CriarAsync(_ana, Nome("A"));
        var b = await CriarAsync(_ana, Nome("B"));
        var nome = Nome("Frete");
        await CriarAsync(_ana, nome, pai: Id(a));

        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U(Rota), Dados(nome.ToUpperInvariant(), "Despesa", Id(a)))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await _ana.PostAsJsonAsync(U(Rota), Dados(nome, "Despesa", Id(b)))).StatusCode);

        // A outra empresa tem as dela.
        Assert.Equal(HttpStatusCode.Created, (await _bia.PostAsJsonAsync(U(Rota), Dados(nome))).StatusCode);
    }

    [Fact]
    public async Task Recusa_ciclo_pai_inexistente_pai_de_outra_empresa_e_pai_desativado()
    {
        var raiz = await CriarAsync(_ana, Nome("Raiz"));
        var filha = await CriarAsync(_ana, Nome("Filha"), pai: Id(raiz));

        // A raiz não pode ir para dentro da própria filha, nem de si mesma.
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U($"{Rota}/{Id(raiz)}"), Dados(raiz.GetProperty("nome").GetString()!, "Despesa", Id(filha), Versao(raiz)))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U($"{Rota}/{Id(raiz)}"), Dados(raiz.GetProperty("nome").GetString()!, "Despesa", Id(raiz), Versao(raiz)))).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U(Rota), Dados(Nome("X"), "Despesa", Guid.NewGuid()))).StatusCode);

        var deOutraEmpresa = await CriarAsync(_bia, Nome("Alheia"));
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U(Rota), Dados(Nome("X"), "Despesa", Id(deOutraEmpresa)))).StatusCode);

        // Pai desativado não recebe filha nova.
        var inativa = await CriarAsync(_ana, Nome("Inativa"));
        (await _ana.PostAsync(U($"{Rota}/{Id(inativa)}/desativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U(Rota), Dados(Nome("X"), "Despesa", Id(inativa)))).StatusCode);
    }

    [Fact]
    public async Task Nao_desativa_com_subcategorias_ativas_e_nao_reativa_sob_pai_desativado()
    {
        var raiz = await CriarAsync(_ana, Nome("Raiz"));
        var filha = await CriarAsync(_ana, Nome("Filha"), pai: Id(raiz));

        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsync(U($"{Rota}/{Id(raiz)}/desativar"), null)).StatusCode);

        (await _ana.PostAsync(U($"{Rota}/{Id(filha)}/desativar"), null)).EnsureSuccessStatusCode();
        (await _ana.PostAsync(U($"{Rota}/{Id(raiz)}/desativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsync(U($"{Rota}/{Id(filha)}/reativar"), null)).StatusCode);

        (await _ana.PostAsync(U($"{Rota}/{Id(raiz)}/reativar"), null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsync(U($"{Rota}/{Id(filha)}/reativar"), null)).StatusCode);
    }

    [Fact]
    public async Task A_arvore_tem_no_maximo_oito_niveis()
    {
        Guid? pai = null;
        for (var nivel = 1; nivel <= 8; nivel++)
        {
            pai = Id(await CriarAsync(_ana, Nome($"N{nivel}"), pai: pai));
        }

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U(Rota), Dados(Nome("N9"), "Despesa", pai))).StatusCode);
    }

    [Fact]
    public async Task A_lista_vem_na_ordem_da_arvore_e_a_busca_traz_o_contexto_esmaecido()
    {
        var prefixo = Nome("Arv");
        var raiz = await CriarAsync(_ana, $"{prefixo} Pessoal");
        var salarios = await CriarAsync(_ana, $"{prefixo} Salarios", pai: Id(raiz));
        await CriarAsync(_ana, $"{prefixo} Ferias", pai: Id(salarios));
        await CriarAsync(_ana, $"{prefixo} Aluguel");

        var todas = await _ana.GetFromJsonAsync<JsonElement>(U($"{Rota}?busca={prefixo}"));
        Assert.Equal(
            [$"{prefixo} Aluguel", $"{prefixo} Pessoal", $"{prefixo} Pessoal › {prefixo} Salarios", $"{prefixo} Pessoal › {prefixo} Salarios › {prefixo} Ferias"],
            todas.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("caminho").GetString()));

        // A busca casa com o caminho inteiro. Buscar a folha traz as de cima, esmaecidas; só a achada vem com encontrada verdadeira.
        var folha = await _ana.GetFromJsonAsync<JsonElement>(U($"{Rota}?busca={prefixo}%20Ferias"));
        var linhas = folha.GetProperty("itens").EnumerateArray().ToList();
        Assert.Equal(3, linhas.Count);
        Assert.Equal([false, false, true], linhas.Select(l => l.GetProperty("encontrada").GetBoolean()));

        // Buscar o do meio traz a de cima (contexto) e a de baixo, que também casa pelo caminho.
        var meio = await _ana.GetFromJsonAsync<JsonElement>(U($"{Rota}?busca={prefixo}%20Salarios"));
        Assert.Equal([false, true, true], meio.GetProperty("itens").EnumerateArray().Select(l => l.GetProperty("encontrada").GetBoolean()));
    }

    [Fact]
    public async Task Filtra_por_natureza_e_por_situacao_e_recusa_filtro_invalido()
    {
        var prefixo = Nome("Fil");
        await CriarAsync(_ana, $"{prefixo} receita", "Receita");
        await CriarAsync(_ana, $"{prefixo} despesa", "Despesa");

        var despesas = await _ana.GetFromJsonAsync<JsonElement>(U($"{Rota}?busca={prefixo}&filtro=natureza:Despesa"));
        Assert.Equal([$"{prefixo} despesa"], despesas.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()));

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"{Rota}?filtro=natureza:Outra"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"{Rota}?filtro=cor:azul"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"{Rota}?ordenar=natureza"))).StatusCode);
    }

    [Fact]
    public async Task Atualizar_exige_a_versao_e_uma_edicao_velha_e_conflito()
    {
        var nome = Nome("Cat");
        var criada = await CriarAsync(_ana, nome);

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U($"{Rota}/{Id(criada)}"), Dados(nome))).StatusCode);
        var ok = await _ana.PutAsJsonAsync(U($"{Rota}/{Id(criada)}"), Dados($"{nome} 2", "Despesa", null, Versao(criada)));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PutAsJsonAsync(U($"{Rota}/{Id(criada)}"), Dados($"{nome} 3", "Despesa", null, Versao(criada)))).StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_as_categorias_da_outra_e_sem_empresa_o_acesso_e_negado()
    {
        var criada = await CriarAsync(_ana, Nome("Sigilo"));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"{Rota}/{Id(criada)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"{Rota}/{Id(criada)}/desativar"), null)).StatusCode);
        Assert.DoesNotContain((await _bia.GetFromJsonAsync<JsonElement>(U($"{Rota}/arvore"))).EnumerateArray(), c => c.GetProperty("id").GetGuid() == Id(criada));

        var semEmpresa = await _admin.GetAsync(U(Rota));
        Assert.True(semEmpresa.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized, semEmpresa.StatusCode.ToString());
    }
}
