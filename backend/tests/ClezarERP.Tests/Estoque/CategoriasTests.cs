using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class CategoriasTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static object Dados(string nome, Guid? pai = null, uint? versao = null) => new { nome, parentId = pai, versao };

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<JsonElement> CriarAsync(HttpClient cliente, string nome, JsonElement? pai = null)
    {
        var r = await cliente.PostAsJsonAsync(U("/api/estoque/categorias"), Dados(nome, pai?.GetProperty("id").GetGuid()));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static Task<HttpResponseMessage> EditarAsync(HttpClient cliente, JsonElement categoria, string nome, Guid? pai) =>
        cliente.PutAsJsonAsync(U($"/api/estoque/categorias/{categoria.GetProperty("id").GetGuid()}"), Dados(nome, pai, (uint)categoria.GetProperty("versao").GetInt64()));

    private static async Task<List<string>> CaminhosAsync(HttpClient cliente, string consulta = "")
    {
        var pagina = await cliente.GetFromJsonAsync<JsonElement>(U($"/api/estoque/categorias?{consulta}"));
        return [.. pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("caminho").GetString()!)];
    }

    private static Guid Id(JsonElement c) => c.GetProperty("id").GetGuid();

    private static async Task<JsonElement> ErrosAsync(HttpResponseMessage r) => (await CorpoAsync(r)).GetProperty("errors");

    [Fact]
    public async Task Cria_raiz_e_filha_com_caminho_nivel_e_nome_sem_espacos_nas_pontas()
    {
        var raiz = await CriarAsync(_ana, "  Feminino  ");
        var filha = await CriarAsync(_ana, "Adulto", raiz);

        Assert.Equal("Feminino", raiz.GetProperty("nome").GetString());
        Assert.Equal(JsonValueKind.Null, raiz.GetProperty("parentId").ValueKind);
        Assert.Equal("Feminino › Adulto", filha.GetProperty("caminho").GetString());
        Assert.Equal(Id(raiz), filha.GetProperty("parentId").GetGuid());

        var arvore = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/categorias/arvore"));
        Assert.Equal([1, 2], arvore.EnumerateArray().Select(c => c.GetProperty("nivel").GetInt32()));

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados(" "))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados(new string('x', 101)))).StatusCode);
    }

    [Fact]
    public async Task Nome_e_unico_entre_irmas_sem_diferenciar_maiusculas_mas_repete_em_outro_pai_ou_empresa()
    {
        var feminino = await CriarAsync(_ana, "Feminino");
        var masculino = await CriarAsync(_ana, "Masculino");
        await CriarAsync(_ana, "Curto", feminino);

        var repetida = await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados("CURTO", Id(feminino)));
        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
        Assert.True((await ErrosAsync(repetida)).TryGetProperty("nome", out _));

        var raizRepetida = await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados("feminino"));
        Assert.Equal(HttpStatusCode.Conflict, raizRepetida.StatusCode);

        await CriarAsync(_ana, "Curto", masculino);
        await CriarAsync(_bia, "Feminino");
    }

    [Fact]
    public async Task Mover_atualiza_o_caminho_e_recusa_ciclo_e_nome_repetido_no_destino()
    {
        var feminino = await CriarAsync(_ana, "Feminino");
        var adulto = await CriarAsync(_ana, "Adulto", feminino);
        var curto = await CriarAsync(_ana, "Curto", adulto);
        var infantil = await CriarAsync(_ana, "Infantil");

        // Mover a árvore Adulto (com Curto) para dentro de Infantil.
        var movida = await EditarAsync(_ana, adulto, "Adulto", Id(infantil));
        Assert.Equal(HttpStatusCode.OK, movida.StatusCode);
        Assert.Equal("Infantil › Adulto", (await CorpoAsync(movida)).GetProperty("caminho").GetString());
        Assert.Equal("Infantil › Adulto › Curto", (await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/categorias/{Id(curto)}"))).GetProperty("caminho").GetString());

        // Ciclo: Infantil para dentro do próprio Curto, ou de si mesma.
        var infantilAtual = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/categorias/{Id(infantil)}"));
        var ciclo = await EditarAsync(_ana, infantilAtual, "Infantil", Id(curto));
        Assert.Equal(HttpStatusCode.BadRequest, ciclo.StatusCode);
        Assert.True((await ErrosAsync(ciclo)).TryGetProperty("parentId", out _));
        Assert.Equal(HttpStatusCode.BadRequest, (await EditarAsync(_ana, infantilAtual, "Infantil", Id(infantil))).StatusCode);

        // Nome repetido no destino: outro "Adulto" já existe na raiz de Feminino, e movemos este de volta.
        var adultoAtual = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/categorias/{Id(adulto)}"));
        await CriarAsync(_ana, "Adulto", feminino);
        Assert.Equal(HttpStatusCode.Conflict, (await EditarAsync(_ana, adultoAtual, "Adulto", Id(feminino))).StatusCode);

        // Voltar para a raiz também vale, e manter o próprio nome em outra caixa não conflita consigo.
        var paraRaiz = await EditarAsync(_ana, adultoAtual, "ADULTO", null);
        Assert.Equal(HttpStatusCode.OK, paraRaiz.StatusCode);
        Assert.Equal("ADULTO", (await CorpoAsync(paraRaiz)).GetProperty("caminho").GetString());
    }

    [Fact]
    public async Task A_arvore_para_na_profundidade_maxima_considerando_a_subarvore_ao_mover()
    {
        var atual = await CriarAsync(_ana, "Nivel 1");
        var cadeia = new List<JsonElement> { atual };
        for (var nivel = 2; nivel <= 8; nivel++)
        {
            atual = await CriarAsync(_ana, $"Nivel {nivel}", atual);
            cadeia.Add(atual);
        }

        var nono = await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados("Nivel 9", Id(atual)));
        Assert.Equal(HttpStatusCode.BadRequest, nono.StatusCode);
        Assert.True((await ErrosAsync(nono)).TryGetProperty("parentId", out _));

        // Mover uma raiz com filha para baixo do nível 8 estoura a altura, mesmo que ela sozinha coubesse.
        var raiz2 = await CriarAsync(_ana, "Outra raiz");
        await CriarAsync(_ana, "Filha da outra", raiz2);
        Assert.Equal(HttpStatusCode.BadRequest, (await EditarAsync(_ana, raiz2, "Outra raiz", Id(cadeia[6]))).StatusCode);
    }

    [Fact]
    public async Task Desativar_exige_filhas_inativas_e_reativar_exige_o_pai_ativo()
    {
        var feminino = await CriarAsync(_ana, "Feminino");
        var adulto = await CriarAsync(_ana, "Adulto", feminino);

        var bloqueada = await _ana.PostAsync(U($"/api/estoque/categorias/{Id(feminino)}/desativar"), null);
        Assert.Equal(HttpStatusCode.Conflict, bloqueada.StatusCode);
        Assert.True((await ErrosAsync(bloqueada)).TryGetProperty("situacao", out _));

        (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(adulto)}/desativar"), null)).EnsureSuccessStatusCode();
        (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(feminino)}/desativar"), null)).EnsureSuccessStatusCode();

        // Pai desativado: não aceita filha nova, nem a filha reativada.
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/estoque/categorias"), Dados("Infantil", Id(feminino)))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(adulto)}/reativar"), null)).StatusCode);

        (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(feminino)}/reativar"), null)).EnsureSuccessStatusCode();
        (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(adulto)}/reativar"), null)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Listagem_vem_na_ordem_da_arvore_busca_sem_acento_filtra_ordena_e_pagina()
    {
        var colecao = await CriarAsync(_ana, "Coleção");
        await CriarAsync(_ana, "Verão", colecao);
        var antiga = await CriarAsync(_ana, "Antiga");
        await CriarAsync(_ana, "Inverno", colecao);
        (await _ana.PostAsync(U($"/api/estoque/categorias/{Id(antiga)}/desativar"), null)).EnsureSuccessStatusCode();

        Assert.Equal(["Antiga", "Coleção", "Coleção › Inverno", "Coleção › Verão"], await CaminhosAsync(_ana));
        Assert.Equal(["Coleção", "Coleção › Inverno", "Coleção › Verão"], await CaminhosAsync(_ana, "busca=colecao"));
        Assert.Equal(["Antiga"], await CaminhosAsync(_ana, "filtro=ativo:false"));
        // Achada no lugar dela: com a categoria de cima.
        Assert.Equal(["Coleção", "Coleção › Inverno"], await CaminhosAsync(_ana, "filtro=nome:INVERNO"));
        Assert.Equal(["Coleção", "Coleção › Inverno", "Coleção › Verão"], await CaminhosAsync(_ana, "filtro=caminho:cole%C3%A7%C3%A3o %E2%80%BA"));
        Assert.Equal(["Coleção › Verão", "Coleção › Inverno", "Coleção", "Antiga"], await CaminhosAsync(_ana, "ordenar=nome:desc"));

        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/categorias?pagina=2&tamanho=3"));
        Assert.Equal(4, pagina.GetProperty("total").GetInt32());
        Assert.Single(pagina.GetProperty("itens").EnumerateArray());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U("/api/estoque/categorias?filtro=cor:azul"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U("/api/estoque/categorias?ordenar=cor"))).StatusCode);
    }

    private static async Task<List<(string Caminho, bool Encontrada)>> LinhasAsync(HttpClient cliente, string consulta)
    {
        var pagina = await cliente.GetFromJsonAsync<JsonElement>(U($"/api/estoque/categorias?{consulta}"));
        return [.. pagina.GetProperty("itens").EnumerateArray().Select(i => (i.GetProperty("caminho").GetString()!, i.GetProperty("encontrada").GetBoolean()))];
    }

    private async Task<(JsonElement Feminino, JsonElement Masculino)> DuasArvoresAsync()
    {
        var feminino = await CriarAsync(_ana, "Feminino");
        var masculino = await CriarAsync(_ana, "Masculino");
        foreach (var raiz in new[] { feminino, masculino })
        {
            var adulto = await CriarAsync(_ana, "Adulto", raiz);
            await CriarAsync(_ana, "Curto", adulto);
            await CriarAsync(_ana, "Longo", adulto);
        }

        await CriarAsync(_ana, "Infantil");
        return (feminino, masculino);
    }

    [Fact]
    public async Task Buscar_traz_cada_achada_no_lugar_dela_na_arvore_com_as_de_cima_esmaecidas()
    {
        await DuasArvoresAsync();

        // "curto" existe nas duas árvores: cada uma vem inteira até ele, e só ele é "encontrada".
        Assert.Equal(
            [
                ("Feminino", false), ("Feminino › Adulto", false), ("Feminino › Adulto › Curto", true),
                ("Masculino", false), ("Masculino › Adulto", false), ("Masculino › Adulto › Curto", true),
            ],
            await LinhasAsync(_ana, "busca=curto"));

        // Sem busca, todas são "encontradas" (nada é só contexto).
        Assert.All(await LinhasAsync(_ana, ""), l => Assert.True(l.Encontrada));
    }

    [Fact]
    public async Task Filtrar_pelo_nome_traz_tambem_o_que_esta_abaixo_das_achadas_e_respeita_a_situacao_pedida()
    {
        var (feminino, _) = await DuasArvoresAsync();
        var longoDaFeminino = (await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/categorias/arvore"))).EnumerateArray().Single(c => c.GetProperty("caminho").GetString() == "Feminino › Adulto › Longo");
        (await _ana.PostAsync(U($"/api/estoque/categorias/{longoDaFeminino.GetProperty("id").GetGuid()}/desativar"), null)).EnsureSuccessStatusCode();

        // Achada: só os dois "Adulto". Vêm as de cima (Feminino e Masculino) e as de baixo (Curto e Longo), esmaecidas.
        var todas = await LinhasAsync(_ana, "filtro=nome:adulto");
        Assert.Equal(
            [
                ("Feminino", false), ("Feminino › Adulto", true), ("Feminino › Adulto › Curto", false), ("Feminino › Adulto › Longo", false),
                ("Masculino", false), ("Masculino › Adulto", true), ("Masculino › Adulto › Curto", false), ("Masculino › Adulto › Longo", false),
            ],
            todas);

        // Só as ativas: o "Longo" desativado não aparece nem como contexto.
        Assert.DoesNotContain(await LinhasAsync(_ana, "filtro=nome:adulto&filtro=ativo:true"), l => l.Caminho == "Feminino › Adulto › Longo");
        Assert.Contains(await LinhasAsync(_ana, "filtro=nome:adulto&filtro=ativo:true"), l => l.Caminho == "Feminino › Adulto › Curto");

        // Achar só o desativado também mostra onde ele está.
        Assert.Equal(
            [("Feminino", false), ("Feminino › Adulto", false), ("Feminino › Adulto › Longo", true)],
            await LinhasAsync(_ana, "filtro=ativo:false"));
        Assert.True(feminino.GetProperty("ativo").GetBoolean());
    }

    [Fact]
    public async Task Ordenar_por_outra_coluna_desfaz_a_arvore_e_traz_so_as_achadas()
    {
        await DuasArvoresAsync();

        var linhas = await LinhasAsync(_ana, "busca=curto&ordenar=nome:asc");

        Assert.Equal(["Feminino › Adulto › Curto", "Masculino › Adulto › Curto"], linhas.Select(l => l.Caminho));
        Assert.All(linhas, l => Assert.True(l.Encontrada));
    }

    [Fact]
    public async Task Atualiza_so_com_a_versao_certa()
    {
        var criada = await CriarAsync(_ana, "Feminino");

        var ok = await EditarAsync(_ana, criada, "Feminino editado", null);
        var velha = await EditarAsync(_ana, criada, "Outra edição", null);
        var ausente = await _ana.PutAsJsonAsync(U($"/api/estoque/categorias/{Id(criada)}"), Dados("Sem versão"));

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, ausente.StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_usa_a_categoria_da_outra_e_sem_empresa_o_acesso_e_negado()
    {
        var daAna = await CriarAsync(_ana, "Sigilo");

        Assert.Empty(await CaminhosAsync(_bia));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/estoque/categorias/{Id(daAna)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await EditarAsync(_bia, daAna, "Invasão", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/estoque/categorias/{Id(daAna)}/desativar"), null)).StatusCode);

        // Pai de outra empresa é como pai que não existe.
        Assert.Equal(HttpStatusCode.BadRequest, (await _bia.PostAsJsonAsync(U("/api/estoque/categorias"), Dados("Filha", Id(daAna)))).StatusCode);

        var a = await _cenario.CriarEmpresaAsync(_admin);
        var b = await _cenario.CriarEmpresaAsync(_admin);
        using var semEmpresa = await _cenario.UsuarioSemEmpresaAtivaAsync(_admin, a, b);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U("/api/estoque/categorias"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U("/api/estoque/categorias/arvore"))).StatusCode);
    }
}
