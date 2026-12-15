using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class GradesTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static object Tam(string nome, Guid? id = null) => new { id, nome };

    private static object Dados(string nome, IEnumerable<object> tamanhos, uint? versao = null) => new { nome, tamanhos, versao };

    private static IEnumerable<object> Nomes(params string[] nomes) => nomes.Select(n => Tam(n));

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<JsonElement> CriarAsync(HttpClient cliente, string nome, params string[] tamanhos)
    {
        var r = await cliente.PostAsJsonAsync(U("/api/estoque/grades"), Dados(nome, Nomes(tamanhos)));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static Guid Id(JsonElement g) => g.GetProperty("id").GetGuid();

    private static uint Versao(JsonElement g) => (uint)g.GetProperty("versao").GetInt64();

    private static List<string> NomesDosTamanhos(JsonElement g) => [.. g.GetProperty("tamanhos").EnumerateArray().Select(t => t.GetProperty("nome").GetString()!)];

    private static Guid IdDoTamanho(JsonElement g, string nome) => g.GetProperty("tamanhos").EnumerateArray().Single(t => t.GetProperty("nome").GetString() == nome).GetProperty("id").GetGuid();

    private static Task<HttpResponseMessage> EditarAsync(HttpClient cliente, JsonElement grade, string nome, IEnumerable<object> tamanhos, uint? versao = null) =>
        cliente.PutAsJsonAsync(U($"/api/estoque/grades/{Id(grade)}"), Dados(nome, tamanhos, versao ?? Versao(grade)));

    private static async Task<JsonElement> ErrosAsync(HttpResponseMessage r) => (await CorpoAsync(r)).GetProperty("errors");

    [Fact]
    public async Task Cria_com_os_tamanhos_na_ordem_em_que_vieram_e_sem_espacos_nas_pontas()
    {
        var grade = await CriarAsync(_ana, "  Adulto ", " P", "M", "G ", "GG");

        Assert.Equal("Adulto", grade.GetProperty("nome").GetString());
        Assert.Equal(["P", "M", "G", "GG"], NomesDosTamanhos(grade));
        Assert.True(grade.GetProperty("ativo").GetBoolean());

        var lida = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(grade)}"));
        Assert.Equal(["P", "M", "G", "GG"], NomesDosTamanhos(lida));
    }

    [Fact]
    public async Task Grava_os_tamanhos_em_maiusculas_na_criacao_e_na_edicao_e_numeros_nao_mudam()
    {
        var grade = await CriarAsync(_ana, "Adulto", "p", " gg ", "único", "10");
        Assert.Equal(["P", "GG", "ÚNICO", "10"], NomesDosTamanhos(grade));

        var editada = await EditarAsync(_ana, grade, "Adulto", [Tam("m", IdDoTamanho(grade, "P")), Tam("g")]);
        Assert.Equal(HttpStatusCode.OK, editada.StatusCode);
        Assert.Equal(["M", "G"], NomesDosTamanhos(await CorpoAsync(editada)));
        Assert.Equal(["M", "G"], NomesDosTamanhos(await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(grade)}"))));
    }

    [Fact]
    public async Task Recusa_grade_sem_tamanho_com_tamanho_vazio_ou_repetido_e_com_nome_curto()
    {
        var semTamanho = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Vazia", []));
        Assert.Equal(HttpStatusCode.BadRequest, semTamanho.StatusCode);
        Assert.True((await ErrosAsync(semTamanho)).TryGetProperty("Tamanhos", out _));

        var tamanhoVazio = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Com vazio", Nomes("P", " ")));
        Assert.Equal(HttpStatusCode.BadRequest, tamanhoVazio.StatusCode);
        Assert.True((await ErrosAsync(tamanhoVazio)).TryGetProperty("Tamanhos[1].Nome", out _));

        var repetido = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Repetida", Nomes("P", "M", "p")));
        Assert.Equal(HttpStatusCode.BadRequest, repetido.StatusCode);

        var longo = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Longo", Nomes(new string('x', 21))));
        Assert.Equal(HttpStatusCode.BadRequest, longo.StatusCode);

        var demais = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Demais", Nomes([.. Enumerable.Range(1, 31).Select(i => $"T{i}")])));
        Assert.Equal(HttpStatusCode.BadRequest, demais.StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("A", Nomes("P")))).StatusCode);

        var comId = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("Com id", [Tam("P", Guid.NewGuid())]));
        Assert.Equal(HttpStatusCode.BadRequest, comId.StatusCode);
        Assert.True((await ErrosAsync(comId)).TryGetProperty("tamanhos", out _));
    }

    [Fact]
    public async Task Nome_da_grade_e_unico_por_empresa_sem_diferenciar_maiusculas()
    {
        var adulto = await CriarAsync(_ana, "Adulto", "P", "M");

        var repetida = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), Dados("ADULTO", Nomes("G")));
        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
        Assert.True((await ErrosAsync(repetida)).TryGetProperty("nome", out _));

        var infantil = await CriarAsync(_ana, "Infantil", "2", "4");
        Assert.Equal(HttpStatusCode.Conflict, (await EditarAsync(_ana, infantil, "adulto", Nomes("2", "4"))).StatusCode);

        // Manter o próprio nome em outra caixa não conflita consigo, e outra empresa pode ter o mesmo nome.
        Assert.Equal(HttpStatusCode.OK, (await EditarAsync(_ana, adulto, "ADULTO", Nomes("P", "M"))).StatusCode);
        await CriarAsync(_bia, "Adulto", "P");
    }

    [Fact]
    public async Task Edita_renomeando_reordenando_acrescentando_e_removendo_tamanhos_sem_perder_o_id_dos_que_ficam()
    {
        var grade = await CriarAsync(_ana, "Adulto", "P", "M", "G");
        var idM = IdDoTamanho(grade, "M");
        var idG = IdDoTamanho(grade, "G");

        // P sai; G sobe para a frente, M vira "MÉDIO" e vai para o fim; GG entra.
        var r = await EditarAsync(_ana, grade, "Adulto", [Tam("G", idG), Tam("GG"), Tam("MÉDIO", idM)]);
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var editada = await CorpoAsync(r);

        Assert.Equal(["G", "GG", "MÉDIO"], NomesDosTamanhos(editada));
        Assert.Equal(idG, IdDoTamanho(editada, "G"));
        Assert.Equal(idM, IdDoTamanho(editada, "MÉDIO"));

        var lida = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(grade)}"));
        Assert.Equal(["G", "GG", "MÉDIO"], NomesDosTamanhos(lida));

        // Só reordenar, mantendo os nomes, não esbarra na unicidade.
        var trocada = await EditarAsync(_ana, lida, "Adulto", [Tam("MÉDIO", IdDoTamanho(lida, "MÉDIO")), Tam("G", idG), Tam("GG", IdDoTamanho(lida, "GG"))]);
        Assert.Equal(HttpStatusCode.OK, trocada.StatusCode);
        Assert.Equal(["MÉDIO", "G", "GG"], NomesDosTamanhos(await CorpoAsync(trocada)));
    }

    [Fact]
    public async Task Trocar_os_nomes_de_dois_tamanhos_entre_si_e_recusado_com_mensagem_de_tamanho_e_nada_muda()
    {
        var grade = await CriarAsync(_ana, "Adulto", "P", "M");

        var troca = await EditarAsync(_ana, grade, "Adulto", [Tam("M", IdDoTamanho(grade, "P")), Tam("P", IdDoTamanho(grade, "M"))]);

        Assert.Equal(HttpStatusCode.BadRequest, troca.StatusCode);
        Assert.True((await ErrosAsync(troca)).TryGetProperty("tamanhos", out _));
        Assert.Equal(["P", "M"], NomesDosTamanhos(await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(grade)}"))));
    }

    [Fact]
    public async Task Recusa_tamanho_que_nao_e_da_grade_ou_repetido_pelo_id()
    {
        var adulto = await CriarAsync(_ana, "Adulto", "P", "M");
        var infantil = await CriarAsync(_ana, "Infantil", "2", "4");
        var idP = IdDoTamanho(adulto, "P");

        var deOutraGrade = await EditarAsync(_ana, adulto, "Adulto", [Tam("P", idP), Tam("2", IdDoTamanho(infantil, "2"))]);
        Assert.Equal(HttpStatusCode.BadRequest, deOutraGrade.StatusCode);
        Assert.True((await ErrosAsync(deOutraGrade)).TryGetProperty("tamanhos", out _));

        var idRepetido = await EditarAsync(_ana, adulto, "Adulto", [Tam("P", idP), Tam("Pp", idP)]);
        Assert.Equal(HttpStatusCode.BadRequest, idRepetido.StatusCode);

        // Nada foi gravado pelas tentativas recusadas.
        Assert.Equal(["P", "M"], NomesDosTamanhos(await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(adulto)}"))));
    }

    [Fact]
    public async Task Mexer_so_nos_tamanhos_tambem_conta_para_a_versao_da_grade()
    {
        var grade = await CriarAsync(_ana, "Adulto", "P", "M");
        var v1 = Versao(grade);

        var primeira = await EditarAsync(_ana, grade, "Adulto", [Tam("P", IdDoTamanho(grade, "P")), Tam("M", IdDoTamanho(grade, "M")), Tam("G")], v1);
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        Assert.NotEqual(v1, Versao(await CorpoAsync(primeira)));

        // Outra pessoa partiu da mesma versão e só mexeu nos tamanhos: tem de ser recusada, não sobrescrever.
        var velha = await EditarAsync(_ana, grade, "Adulto", Nomes("P"), v1);
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);

        var semVersao = await _ana.PutAsJsonAsync(U($"/api/estoque/grades/{Id(grade)}"), Dados("Adulto", Nomes("P")));
        Assert.Equal(HttpStatusCode.BadRequest, semVersao.StatusCode);
    }

    [Fact]
    public async Task Desativar_reativar_e_listagem_com_tamanhos_na_ordem_busca_filtro_e_ordenacao()
    {
        var adulto = await CriarAsync(_ana, "Adulto", "P", "M", "G", "GG");
        await CriarAsync(_ana, "Infantil", "2", "4", "6");
        var antiga = await CriarAsync(_ana, "Antiga", "U");
        (await _ana.PostAsync(U($"/api/estoque/grades/{Id(antiga)}/desativar"), null)).EnsureSuccessStatusCode();

        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/grades"));
        Assert.Equal(3, pagina.GetProperty("total").GetInt32());
        var linhas = pagina.GetProperty("itens").EnumerateArray().ToList();
        Assert.Equal(["Adulto", "Antiga", "Infantil"], linhas.Select(l => l.GetProperty("nome").GetString()));
        Assert.Equal(["P", "M", "G", "GG"], linhas[0].GetProperty("tamanhos").EnumerateArray().Select(t => t.GetString()));
        Assert.Equal(["2", "4", "6"], linhas[2].GetProperty("tamanhos").EnumerateArray().Select(t => t.GetString()));

        static async Task<List<string>> NomesAsync(HttpClient c, string consulta) =>
            [.. (await c.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades?{consulta}"))).GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()!)];

        Assert.Equal(["Infantil"], await NomesAsync(_ana, "busca=infa"));
        Assert.Equal(["Antiga"], await NomesAsync(_ana, "filtro=ativo:false"));
        Assert.Equal(["Infantil", "Antiga", "Adulto"], await NomesAsync(_ana, "ordenar=nome:desc"));

        (await _ana.PostAsync(U($"/api/estoque/grades/{Id(antiga)}/reativar"), null)).EnsureSuccessStatusCode();
        Assert.Empty(await NomesAsync(_ana, "filtro=ativo:false"));
        Assert.Equal(["P", "M", "G", "GG"], NomesDosTamanhos(await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(adulto)}"))));
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_altera_a_grade_da_outra_e_sem_empresa_o_acesso_e_negado()
    {
        var daAna = await CriarAsync(_ana, "Sigilo", "P", "M");

        Assert.Empty((await _bia.GetFromJsonAsync<JsonElement>(U("/api/estoque/grades"))).GetProperty("itens").EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/estoque/grades/{Id(daAna)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await EditarAsync(_bia, daAna, "Invasão", Nomes("P"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/estoque/grades/{Id(daAna)}/desativar"), null)).StatusCode);

        var a = await _cenario.CriarEmpresaAsync(_admin);
        var b = await _cenario.CriarEmpresaAsync(_admin);
        using var semEmpresa = await _cenario.UsuarioSemEmpresaAtivaAsync(_admin, a, b);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U("/api/estoque/grades"))).StatusCode);
    }
}
