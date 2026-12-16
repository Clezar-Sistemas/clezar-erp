using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class ProdutosTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static Guid Id(JsonElement e) => e.GetProperty("id").GetGuid();

    private static uint Versao(JsonElement e) => (uint)e.GetProperty("versao").GetInt64();

    private static async Task<Guid> CriarIdAsync(HttpClient c, string url, object dados)
    {
        var r = await c.PostAsJsonAsync(U(url), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return Id(await CorpoAsync(r));
    }

    private static async Task<JsonElement> GradeAsync(HttpClient c, string nome, params string[] tamanhos)
    {
        var r = await c.PostAsJsonAsync(U("/api/estoque/grades"), new { nome, tamanhos = tamanhos.Select(t => new { id = (Guid?)null, nome = t }) });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private sealed record Base(Guid Marca, Guid Grade);

    private static async Task<Base> BaseAsync(HttpClient c, string sufixo = "")
    {
        var marca = await CriarIdAsync(c, "/api/estoque/marcas", new { nome = "Marca" + sufixo });
        var grade = await GradeAsync(c, "Adulto" + sufixo, "P", "M", "G");
        return new Base(marca, Id(grade));
    }

    private static object Dados(Base b, string referencia = "R001", string nome = "Pijama longo", Guid? categoria = null, Guid? colecao = null, Guid? composicao = null, uint? versao = null, Guid? grade = null, bool fechado = false) =>
        new
        {
            referencia,
            nome,
            marcaId = b.Marca,
            categoriaId = categoria,
            colecaoId = colecao,
            composicaoId = composicao,
            fechado,
            gradeId = grade ?? b.Grade,
            precoVarejo = 89.9m,
            precoAtacado = 59.9m,
            custo = (decimal?)null,
            versao,
        };

    private static async Task<JsonElement> CriarAsync(HttpClient c, object dados)
    {
        var r = await c.PostAsJsonAsync(U("/api/estoque/produtos"), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static List<string> Tamanhos(JsonElement produto) => [.. produto.GetProperty("skus").EnumerateArray().Select(s => s.GetProperty("tamanho").GetString()!)];

    private static async Task<JsonElement> ErrosAsync(HttpResponseMessage r) => (await CorpoAsync(r)).GetProperty("errors");

    [Fact]
    public async Task Edicao_em_lote_muda_precos_e_situacao_de_varios_produtos_de_uma_vez_so_na_empresa()
    {
        var b = await BaseAsync(_ana);
        var um = Id(await CriarAsync(_ana, Dados(b, "L1", "Pijama um")));
        var dois = Id(await CriarAsync(_ana, Dados(b, "L2", "Pijama dois")));
        var pedido = new { produtoIds = new[] { um, dois }, precoVarejo = new { tipo = "Percentual", valor = 10m }, precoAtacado = new { tipo = "ValorNovo", valor = 65m }, ativo = false };

        var recusada = await _bia.PostAsJsonAsync(U("/api/estoque/produtos/edicao-em-lote"), pedido);
        var semMudanca = await _ana.PostAsJsonAsync(U("/api/estoque/produtos/edicao-em-lote"), new { produtoIds = new[] { um } });
        var r = await _ana.PostAsJsonAsync(U("/api/estoque/produtos/edicao-em-lote"), pedido);

        Assert.Equal(HttpStatusCode.BadRequest, recusada.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, semMudanca.StatusCode);
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(2, (await CorpoAsync(r)).GetProperty("alterados").GetInt32());
        var lido = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/produtos/{dois}")));
        Assert.Equal((98.89m, 65m, false), (lido.GetProperty("precoVarejo").GetDecimal(), lido.GetProperty("precoAtacado").GetDecimal(), lido.GetProperty("ativo").GetBoolean()));
    }

    [Fact]
    public async Task Cria_o_produto_com_um_sku_por_tamanho_da_grade_na_ordem_da_grade()
    {
        var b = await BaseAsync(_ana);

        var produto = await CriarAsync(_ana, Dados(b, " R001 "));

        Assert.Equal("R001", produto.GetProperty("referencia").GetString());
        Assert.Equal(["P", "M", "G"], Tamanhos(produto));
        Assert.All(produto.GetProperty("skus").EnumerateArray(), s => Assert.Equal(0, s.GetProperty("saldo").GetInt32()));
        Assert.Equal("Marca", produto.GetProperty("marca").GetString());
        Assert.Equal("Adulto", produto.GetProperty("grade").GetString());
    }

    [Fact]
    public async Task Sem_referencia_cria_a_automatica_REF_e_segue_a_sequencia_por_empresa()
    {
        var a = await BaseAsync(_ana);
        var b = await BaseAsync(_bia);

        var primeiro = await CriarAsync(_ana, Dados(a, "", "Pijama um"));
        var segundo = await CriarAsync(_ana, Dados(a, "  ", "Pijama dois"));
        var manual = await CriarAsync(_ana, Dados(a, "REF-00007", "Pijama manual"));
        var depois = await CriarAsync(_ana, Dados(a, "", "Pijama depois"));
        var outraEmpresa = await CriarAsync(_bia, Dados(b, "", "Pijama da Bia"));

        Assert.Equal("REF-00001", primeiro.GetProperty("referencia").GetString());
        Assert.Equal("REF-00002", segundo.GetProperty("referencia").GetString());
        Assert.Equal("REF-00007", manual.GetProperty("referencia").GetString());
        Assert.Equal("REF-00008", depois.GetProperty("referencia").GetString());
        Assert.Equal("REF-00001", outraEmpresa.GetProperty("referencia").GetString());
    }

    [Fact]
    public async Task Referencia_e_unica_por_empresa_sem_diferenciar_maiusculas_mas_outra_empresa_pode_usar()
    {
        var a = await BaseAsync(_ana);
        var b = await BaseAsync(_bia);
        await CriarAsync(_ana, Dados(a, "ab-1"));

        var repetida = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "AB-1"));
        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
        Assert.True((await ErrosAsync(repetida)).TryGetProperty("referencia", out _));

        await CriarAsync(_bia, Dados(b, "ab-1"));
    }

    [Fact]
    public async Task Marca_e_obrigatoria_e_precisa_ser_da_empresa_e_estar_ativa()
    {
        var a = await BaseAsync(_ana);
        var deOutraEmpresa = await BaseAsync(_bia, "B");

        var vazia = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), new { referencia = "X", nome = "Pijama", marcaId = Guid.Empty, gradeId = a.Grade, fechado = false, precoVarejo = 1m, precoAtacado = 1m });
        Assert.Equal(HttpStatusCode.BadRequest, vazia.StatusCode);
        Assert.Contains("marcaid", (await ErrosAsync(vazia)).EnumerateObject().Select(p => p.Name.ToLowerInvariant()));

        var alheia = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(new Base(deOutraEmpresa.Marca, a.Grade), "Y"));
        Assert.Equal(HttpStatusCode.BadRequest, alheia.StatusCode);
        Assert.True((await ErrosAsync(alheia)).TryGetProperty("marcaId", out _));

        await _ana.PostAsync(U($"/api/estoque/marcas/{a.Marca}/desativar"), null);
        var inativa = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "Z"));
        Assert.Equal(HttpStatusCode.BadRequest, inativa.StatusCode);
    }

    [Fact]
    public async Task Grade_de_outra_empresa_ou_inativa_e_recusada()
    {
        var a = await BaseAsync(_ana);
        var b = await BaseAsync(_bia, "B");

        var alheia = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R1", grade: b.Grade));
        Assert.Equal(HttpStatusCode.BadRequest, alheia.StatusCode);
        Assert.True((await ErrosAsync(alheia)).TryGetProperty("gradeId", out _));

        await _ana.PostAsync(U($"/api/estoque/grades/{a.Grade}/desativar"), null);
        var inativa = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R2"));
        Assert.Equal(HttpStatusCode.BadRequest, inativa.StatusCode);
    }

    [Fact]
    public async Task Categoria_e_colecao_sao_opcionais_e_se_informadas_precisam_existir()
    {
        var a = await BaseAsync(_ana);
        var categoria = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Feminino", parentId = (Guid?)null });
        var colecao = await CriarIdAsync(_ana, "/api/estoque/colecoes", new { nome = "Inverno" });

        var completo = await CriarAsync(_ana, Dados(a, "R1", categoria: categoria, colecao: colecao));
        Assert.Equal("Feminino", completo.GetProperty("categoria").GetString());
        Assert.Equal("Inverno", completo.GetProperty("colecao").GetString());

        var inexistente = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R2", categoria: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);
        var colecaoInexistente = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R3", colecao: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.BadRequest, colecaoInexistente.StatusCode);
    }

    [Fact]
    public async Task Composicao_e_um_cadastro_opcional_do_produto_e_se_informada_precisa_existir_e_estar_ativa()
    {
        var a = await BaseAsync(_ana);
        var composicao = await CriarIdAsync(_ana, "/api/estoque/composicoes", new { nome = "100% algodão" });

        var produto = await CriarAsync(_ana, Dados(a, "R1", composicao: composicao));
        Assert.Equal("100% algodão", produto.GetProperty("composicao").GetString());

        var inexistente = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R2", composicao: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);
        Assert.True((await ErrosAsync(inexistente)).TryGetProperty("composicaoId", out _));

        // Desativada depois: o produto que já a usa continua podendo ser editado, mas ninguém novo a escolhe.
        await _ana.PostAsync(U($"/api/estoque/composicoes/{composicao}/desativar"), null);
        var editado = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1", "Novo nome", composicao: composicao, versao: Versao(produto)));
        Assert.Equal(HttpStatusCode.OK, editado.StatusCode);
        var nova = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Dados(a, "R3", composicao: composicao));
        Assert.Equal(HttpStatusCode.BadRequest, nova.StatusCode);
    }

    [Fact]
    public async Task Edita_os_dados_mas_a_grade_nao_muda_e_a_versao_e_obrigatoria()
    {
        var a = await BaseAsync(_ana);
        var outraGrade = Id(await GradeAsync(_ana, "Infantil", "2", "4"));
        var produto = await CriarAsync(_ana, Dados(a, "R1"));

        var semVersao = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1"));
        Assert.Equal(HttpStatusCode.BadRequest, semVersao.StatusCode);

        var trocaGrade = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1", grade: outraGrade, versao: Versao(produto)));
        Assert.Equal(HttpStatusCode.BadRequest, trocaGrade.StatusCode);

        var editado = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1-NOVA", "Pijama curto", fechado: true, versao: Versao(produto)));
        Assert.Equal(HttpStatusCode.OK, editado.StatusCode);
        var corpo = await CorpoAsync(editado);
        Assert.Equal("R1-NOVA", corpo.GetProperty("referencia").GetString());
        Assert.Equal("Pijama curto", corpo.GetProperty("nome").GetString());
        Assert.True(corpo.GetProperty("fechado").GetBoolean());
        Assert.Equal(["P", "M", "G"], Tamanhos(corpo));
    }

    [Fact]
    public async Task Edicao_com_versao_velha_e_recusada()
    {
        var a = await BaseAsync(_ana);
        var produto = await CriarAsync(_ana, Dados(a, "R1"));
        var primeira = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1", "Um", versao: Versao(produto)));
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);

        var velha = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1", "Dois", versao: Versao(produto)));
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);
    }

    [Fact]
    public async Task Produto_inativo_continua_apontando_para_marca_desativada_depois()
    {
        var a = await BaseAsync(_ana);
        var produto = await CriarAsync(_ana, Dados(a, "R1"));
        await _ana.PostAsync(U($"/api/estoque/marcas/{a.Marca}/desativar"), null);

        var editado = await _ana.PutAsJsonAsync(U($"/api/estoque/produtos/{Id(produto)}"), Dados(a, "R1", "Novo nome", versao: Versao(produto)));

        Assert.Equal(HttpStatusCode.OK, editado.StatusCode);
    }

    [Fact]
    public async Task Desativa_e_reativa_o_produto()
    {
        var a = await BaseAsync(_ana);
        var produto = await CriarAsync(_ana, Dados(a, "R1"));

        var inativo = await CorpoAsync(await _ana.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/desativar"), null));
        Assert.False(inativo.GetProperty("ativo").GetBoolean());
        var reativo = await CorpoAsync(await _ana.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/reativar"), null));
        Assert.True(reativo.GetProperty("ativo").GetBoolean());
        // Um tamanho específico não se inativa: não há rota para isso.
        var sku = produto.GetProperty("skus")[1].GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/skus/{sku}/desativar"), null)).StatusCode);
    }

    [Fact]
    public async Task Tamanho_novo_na_grade_gera_sku_nos_produtos_dela_e_tamanho_removido_leva_o_sku()
    {
        var a = await BaseAsync(_ana);
        var produto = await CriarAsync(_ana, Dados(a, "R1"));
        var outra = await GradeAsync(_ana, "Infantil", "2", "4");
        var deOutraGrade = await CriarAsync(_ana, Dados(new Base(a.Marca, Id(outra)), "R2"));
        var grade = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{a.Grade}"));
        var tamanhos = grade.GetProperty("tamanhos").EnumerateArray().Select(t => new { id = (Guid?)t.GetProperty("id").GetGuid(), nome = t.GetProperty("nome").GetString() }).ToList();

        // Entra GG e sai M.
        var novos = new List<object> { tamanhos[0], tamanhos[2], new { id = (Guid?)null, nome = "GG" } };
        var editada = await _ana.PutAsJsonAsync(U($"/api/estoque/grades/{a.Grade}"), new { nome = "Adulto", tamanhos = novos, versao = Versao(grade) });
        Assert.Equal(HttpStatusCode.OK, editada.StatusCode);

        var depois = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal(["P", "G", "GG"], Tamanhos(depois));
        var intacto = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(deOutraGrade)}"));
        Assert.Equal(["2", "4"], Tamanhos(intacto));
    }

    [Fact]
    public async Task Lista_em_ordem_de_referencia_com_busca_e_filtros()
    {
        var a = await BaseAsync(_ana);
        await CriarAsync(_ana, Dados(a, "B-2", "Pijama azul", fechado: true));
        await CriarAsync(_ana, Dados(a, "A-1", "Pijama rosa"));
        await CriarAsync(_ana, Dados(a, "C-3", "Camisola"));

        var todos = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos"));
        Assert.Equal(["A-1", "B-2", "C-3"], todos.GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("referencia").GetString()));

        var busca = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos?busca=pijama"));
        Assert.Equal(2, busca.GetProperty("total").GetInt32());

        var fechados = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos?filtro=fechado:true"));
        Assert.Equal(["B-2"], fechados.GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("referencia").GetString()));

        var porMarca = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos?filtro=marcaId:{a.Marca}"));
        Assert.Equal(3, porMarca.GetProperty("total").GetInt32());

        var invalido = await _ana.GetAsync(U("/api/estoque/produtos?filtro=marcaId:abc"));
        Assert.Equal(HttpStatusCode.BadRequest, invalido.StatusCode);
    }

    [Fact]
    public async Task Filtrar_por_categoria_inclui_as_categorias_de_baixo()
    {
        var a = await BaseAsync(_ana);
        var feminino = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Feminino", parentId = (Guid?)null });
        var adulto = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Adulto", parentId = (Guid?)feminino });
        var infantil = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Infantil", parentId = (Guid?)null });
        await CriarAsync(_ana, Dados(a, "R1", categoria: feminino));
        await CriarAsync(_ana, Dados(a, "R2", categoria: adulto));
        await CriarAsync(_ana, Dados(a, "R3", categoria: infantil));
        await CriarAsync(_ana, Dados(a, "R4"));

        var lista = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos?filtro=categoriaId:{feminino}"));

        Assert.Equal(["R1", "R2"], lista.GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("referencia").GetString()));
        Assert.Equal("Feminino › Adulto", lista.GetProperty("itens")[1].GetProperty("categoria").GetString());
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_altera_produto_de_outra()
    {
        var a = await BaseAsync(_ana);
        var produto = await CriarAsync(_ana, Dados(a, "R1"));

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/estoque/produtos/{Id(produto)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/estoque/produtos/{Id(produto)}/desativar"), null)).StatusCode);
        var lista = await _bia.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos"));
        Assert.Equal(0, lista.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Valida_preco_negativo_e_campos_obrigatorios()
    {
        var a = await BaseAsync(_ana);

        var negativo = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), new { referencia = "R1", nome = "Pijama", marcaId = a.Marca, gradeId = a.Grade, fechado = false, precoVarejo = -1m, precoAtacado = 1m });
        Assert.Equal(HttpStatusCode.BadRequest, negativo.StatusCode);

        var vazio = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), new { referencia = " ", nome = "", marcaId = a.Marca, gradeId = a.Grade, fechado = false, precoVarejo = 1m, precoAtacado = 1m });
        Assert.Equal(HttpStatusCode.BadRequest, vazio.StatusCode);
    }
}
