using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

[Collection(PostgresCollection.Nome)]
public sealed class EstoqueTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static readonly string[] Tamanhos = ["P", "M", "G"];

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static Guid Id(JsonElement e) => e.GetProperty("id").GetGuid();

    private static async Task<Guid> CriarIdAsync(HttpClient c, string url, object dados)
    {
        var r = await c.PostAsJsonAsync(U(url), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return Id(await CorpoAsync(r));
    }

    /// <summary>Um produto com grade P, M, G e o estoque inicial dado (por tamanho).</summary>
    private static async Task<JsonElement> ProdutoAsync(HttpClient c, string referencia = "R1", params (string Tamanho, int Quantidade)[] inicial)
    {
        var marca = await CriarIdAsync(c, "/api/estoque/marcas", new { nome = "Marca" + referencia });
        var gradeResposta = await c.PostAsJsonAsync(U("/api/estoque/grades"), new { nome = "Adulto" + referencia, tamanhos = Tamanhos.Select(t => new { id = (Guid?)null, nome = t }) });
        var grade = Id(await CorpoAsync(gradeResposta));
        var r = await c.PostAsJsonAsync(U("/api/estoque/produtos"), new
        {
            referencia,
            nome = "Pijama",
            marcaId = marca,
            fechado = false,
            gradeId = grade,
            precoVarejo = 10m,
            precoAtacado = 8m,
            estoqueInicial = inicial.Select(i => new { tamanho = i.Tamanho, quantidade = i.Quantidade }),
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static Guid Sku(JsonElement produto, string tamanho) =>
        produto.GetProperty("skus").EnumerateArray().Single(s => s.GetProperty("tamanho").GetString() == tamanho).GetProperty("id").GetGuid();

    private static Dictionary<string, int> Saldos(JsonElement produto) =>
        produto.GetProperty("skus").EnumerateArray().ToDictionary(s => s.GetProperty("tamanho").GetString()!, s => s.GetProperty("saldo").GetInt32());

    private static Task<HttpResponseMessage> MovimentarAsync(HttpClient c, JsonElement produto, string tipo, string? obs, params (string Tamanho, int Quantidade)[] itens) =>
        c.PostAsJsonAsync(U("/api/estoque/movimentacoes"), new
        {
            produtoId = Id(produto),
            tipo,
            observacao = obs,
            itens = itens.Select(i => new { skuId = Sku(produto, i.Tamanho), quantidade = i.Quantidade }),
        });

    private static async Task<JsonElement> ErrosAsync(HttpResponseMessage r) => (await CorpoAsync(r)).GetProperty("errors");

    [Fact]
    public async Task Estoque_inicial_no_cadastro_vira_saldo_e_movimentacao_de_estoque_inicial()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("P", 5), ("G", 12));

        Assert.Equal(new Dictionary<string, int> { ["P"] = 5, ["M"] = 0, ["G"] = 12 }, Saldos(produto));
        var historico = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/movimentacoes"));
        Assert.Equal(2, historico.GetProperty("total").GetInt32());
        Assert.All(historico.GetProperty("itens").EnumerateArray(), m =>
        {
            Assert.Equal("EstoqueInicial", m.GetProperty("tipo").GetString());
            Assert.Equal(m.GetProperty("quantidade").GetInt32(), m.GetProperty("saldoApos").GetInt32());
        });
    }

    [Fact]
    public async Task Estoque_inicial_com_tamanho_que_nao_e_da_grade_ou_repetido_recusa_o_cadastro_inteiro()
    {
        var marca = await CriarIdAsync(_ana, "/api/estoque/marcas", new { nome = "Marca X" });
        var gradeResposta = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), new { nome = "G1", tamanhos = new[] { new { id = (Guid?)null, nome = "P" } } });
        var grade = Id(await CorpoAsync(gradeResposta));

        object Pedido(object[] inicial) => new { referencia = "X1", nome = "Pijama", marcaId = marca, fechado = false, gradeId = grade, precoVarejo = 1m, precoAtacado = 1m, estoqueInicial = inicial };

        var inexistente = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Pedido([new { tamanho = "GG", quantidade = 3 }]));
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);
        Assert.True((await ErrosAsync(inexistente)).TryGetProperty("estoqueInicial", out _));

        var repetido = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Pedido([new { tamanho = "P", quantidade = 1 }, new { tamanho = "p", quantidade = 2 }]));
        Assert.Equal(HttpStatusCode.BadRequest, repetido.StatusCode);

        // Nada foi criado.
        var lista = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos"));
        Assert.Equal(0, lista.GetProperty("total").GetInt32());

        var negativo = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), Pedido([new { tamanho = "P", quantidade = -1 }]));
        Assert.Equal(HttpStatusCode.BadRequest, negativo.StatusCode);
    }

    [Fact]
    public async Task Entrada_e_saida_mexem_no_saldo_e_o_historico_guarda_o_saldo_de_depois()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("M", 10));

        var entrada = await MovimentarAsync(_ana, produto, "Entrada", "Compra 123", ("M", 5), ("P", 3));
        Assert.Equal(HttpStatusCode.OK, entrada.StatusCode);
        Assert.Equal(new Dictionary<string, int> { ["P"] = 3, ["M"] = 15, ["G"] = 0 }, Saldos(await CorpoAsync(entrada)));

        var saida = await MovimentarAsync(_ana, produto, "Saida", null, ("M", 4));
        Assert.Equal(11, Saldos(await CorpoAsync(saida))["M"]);

        var historico = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/movimentacoes?filtro=produtoId:{Id(produto)}&filtro=tipo:Saida"));
        var linha = historico.GetProperty("itens")[0];
        Assert.Equal(-4, linha.GetProperty("quantidade").GetInt32());
        Assert.Equal(11, linha.GetProperty("saldoApos").GetInt32());
        Assert.Equal("M", linha.GetProperty("tamanho").GetString());
    }

    [Fact]
    public async Task Saida_maior_que_o_saldo_e_recusada_e_nada_do_lancamento_e_aplicado()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("P", 2), ("M", 10));

        var r = await MovimentarAsync(_ana, produto, "Saida", null, ("M", 3), ("P", 5));

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.True((await ErrosAsync(r)).TryGetProperty("itens", out _));
        var depois = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal(new Dictionary<string, int> { ["P"] = 2, ["M"] = 10, ["G"] = 0 }, Saldos(depois));
        var historico = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/movimentacoes"));
        Assert.Equal(2, historico.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Ajuste_aceita_variacao_com_sinal_exige_observacao_e_nao_deixa_negativo()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("P", 10));

        var semMotivo = await MovimentarAsync(_ana, produto, "Ajuste", null, ("P", -2));
        Assert.Equal(HttpStatusCode.BadRequest, semMotivo.StatusCode);

        var para_menos = await MovimentarAsync(_ana, produto, "Ajuste", "Contagem", ("P", -4));
        Assert.Equal(6, Saldos(await CorpoAsync(para_menos))["P"]);
        var para_mais = await MovimentarAsync(_ana, produto, "Ajuste", "Contagem", ("P", 1));
        Assert.Equal(7, Saldos(await CorpoAsync(para_mais))["P"]);

        var abaixoDeZero = await MovimentarAsync(_ana, produto, "Ajuste", "Contagem", ("P", -8));
        Assert.Equal(HttpStatusCode.BadRequest, abaixoDeZero.StatusCode);
    }

    [Fact]
    public async Task Valida_tipo_quantidade_e_itens_do_pedido()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("P", 10));

        Assert.Equal(HttpStatusCode.BadRequest, (await MovimentarAsync(_ana, produto, "EstoqueInicial", null, ("P", 1))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await MovimentarAsync(_ana, produto, "Entrada", null, ("P", -1))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await MovimentarAsync(_ana, produto, "Entrada", null, ("P", 0))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await MovimentarAsync(_ana, produto, "Entrada", null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await MovimentarAsync(_ana, produto, "Entrada", null, ("P", 1), ("P", 2))).StatusCode);
    }

    [Fact]
    public async Task Sku_de_outro_produto_e_recusado_e_outra_empresa_nao_ve_o_produto()
    {
        var um = await ProdutoAsync(_ana, "R1", ("P", 1));
        var dois = await ProdutoAsync(_ana, "R2", ("P", 1));

        var doOutro = await _ana.PostAsJsonAsync(U("/api/estoque/movimentacoes"), new { produtoId = Id(um), tipo = "Entrada", observacao = (string?)null, itens = new[] { new { skuId = Sku(dois, "P"), quantidade = 1 } } });
        Assert.Equal(HttpStatusCode.BadRequest, doOutro.StatusCode);

        var deOutraEmpresa = await MovimentarAsync(_bia, um, "Entrada", null, ("P", 1));
        Assert.Equal(HttpStatusCode.NotFound, deOutraEmpresa.StatusCode);
        var historicoDela = await _bia.GetFromJsonAsync<JsonElement>(U("/api/estoque/movimentacoes"));
        Assert.Equal(0, historicoDela.GetProperty("total").GetInt32());
        var saldosDela = await _bia.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos"));
        Assert.Equal(0, saldosDela.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Lista_o_saldo_por_produto_com_o_total_e_os_tamanhos_na_ordem_da_grade_inclusive_os_zerados()
    {
        await ProdutoAsync(_ana, "B-2", ("G", 7));
        await ProdutoAsync(_ana, "A-1", ("M", 4), ("P", 1));

        var saldos = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos"));

        Assert.Equal(2, saldos.GetProperty("total").GetInt32());
        var linhas = saldos.GetProperty("itens").EnumerateArray().ToList();
        Assert.Equal(["A-1", "B-2"], linhas.Select(s => s.GetProperty("referencia").GetString()));
        Assert.Equal([5, 7], linhas.Select(s => s.GetProperty("total").GetInt32()));
        Assert.Equal(["P 1", "M 4", "G 0"], linhas[0].GetProperty("tamanhos").EnumerateArray().Select(t => $"{t.GetProperty("tamanho").GetString()} {t.GetProperty("quantidade").GetInt32()}"));
        Assert.Equal(["P 0", "M 0", "G 7"], linhas[1].GetProperty("tamanhos").EnumerateArray().Select(t => $"{t.GetProperty("tamanho").GetString()} {t.GetProperty("quantidade").GetInt32()}"));

        var busca = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos?busca=b-2"));
        Assert.Equal(1, busca.GetProperty("total").GetInt32());
        var porTotal = await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos?ordenar=quantidade:desc"));
        Assert.Equal(["B-2", "A-1"], porTotal.GetProperty("itens").EnumerateArray().Select(s => s.GetProperty("referencia").GetString()));
    }

    [Fact]
    public async Task Filtra_o_saldo_pela_grade_e_pelo_tamanho_que_o_produto_tem()
    {
        await ProdutoAsync(_ana, "B-2", ("M", 7));
        await ProdutoAsync(_ana, "A-1", ("M", 4), ("P", 1));
        var gradeDeA = (await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/produtos?busca=A-1"))).GetProperty("itens")[0].GetProperty("gradeId").GetGuid();

        async Task<List<string?>> Referencias(string consulta) =>
            (await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/saldos?{consulta}"))).GetProperty("itens").EnumerateArray().Select(s => s.GetProperty("referencia").GetString()).ToList();

        Assert.Equal(["A-1", "B-2"], await Referencias("filtro=tamanho:m"));
        Assert.Equal(["A-1"], await Referencias($"filtro=grade:{gradeDeA}"));
        Assert.Equal(["A-1"], await Referencias($"filtro=grade:{gradeDeA}&filtro=tamanho:P"));
        Assert.Empty(await Referencias("filtro=tamanho:XG"));
        Assert.Empty(await Referencias($"filtro=grade:{Guid.NewGuid()}"));
        var linha = (await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos?busca=A-1"))).GetProperty("itens")[0];
        Assert.Equal("AdultoA-1", linha.GetProperty("grade").GetString());
    }

    [Fact]
    public async Task Filtra_o_saldo_pela_categoria_e_inclui_as_de_baixo()
    {
        var feminino = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Feminino", parentId = (Guid?)null });
        var adulto = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Adulto", parentId = (Guid?)feminino });
        var infantil = await CriarIdAsync(_ana, "/api/estoque/categorias", new { nome = "Infantil", parentId = (Guid?)null });
        var marca = await CriarIdAsync(_ana, "/api/estoque/marcas", new { nome = "Marca" });
        var gradeResposta = await _ana.PostAsJsonAsync(U("/api/estoque/grades"), new { nome = "Adulto", tamanhos = Tamanhos.Select(t => new { id = (Guid?)null, nome = t }) });
        var grade = Id(await CorpoAsync(gradeResposta));

        async Task CriarAsync(string referencia, Guid? categoria)
        {
            var r = await _ana.PostAsJsonAsync(U("/api/estoque/produtos"), new { referencia, nome = "Pijama", marcaId = marca, categoriaId = categoria, fechado = false, gradeId = grade, precoVarejo = 10m, precoAtacado = 8m });
            Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        }

        await CriarAsync("R1", feminino);
        await CriarAsync("R2", adulto);
        await CriarAsync("R3", infantil);
        await CriarAsync("R4", null);

        var doFeminino = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/saldos?filtro=categoriaId:{feminino}"));
        Assert.Equal(["R1", "R2"], doFeminino.GetProperty("itens").EnumerateArray().Select(s => s.GetProperty("referencia").GetString()));
        Assert.Equal("Feminino › Adulto", doFeminino.GetProperty("itens")[1].GetProperty("categoria").GetString());
        Assert.Equal(JsonValueKind.Null, (await _ana.GetFromJsonAsync<JsonElement>(U("/api/estoque/saldos?busca=R4"))).GetProperty("itens")[0].GetProperty("categoria").ValueKind);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U("/api/estoque/saldos?filtro=categoriaId:abc"))).StatusCode);
    }

    [Fact]
    public async Task Tamanho_com_movimentacao_nao_pode_ser_removido_da_grade_e_o_sem_movimentacao_sai_com_o_sku()
    {
        var produto = await ProdutoAsync(_ana, "R1", ("G", 3));
        var grade = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{produto.GetProperty("gradeId").GetGuid()}"));
        var tamanhos = grade.GetProperty("tamanhos").EnumerateArray().Select(t => new { id = (Guid?)t.GetProperty("id").GetGuid(), nome = t.GetProperty("nome").GetString() }).ToList();

        var r = await _ana.PutAsJsonAsync(U($"/api/estoque/grades/{Id(grade)}"), new { nome = "Adulto", tamanhos = tamanhos.Where(x => x.nome != "G"), versao = (uint)grade.GetProperty("versao").GetInt64() });

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.True((await ErrosAsync(r)).TryGetProperty("tamanhos", out _));
        var depois = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal(3, Saldos(depois)["G"]);

        // O M nunca se moveu: sai da grade e leva o SKU dele.
        var semM = tamanhos.Where(x => x.nome != "M");
        var grade2 = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/grades/{Id(grade)}"));
        var ok = await _ana.PutAsJsonAsync(U($"/api/estoque/grades/{Id(grade)}"), new { nome = "Adulto", tamanhos = semM, versao = (uint)grade2.GetProperty("versao").GetInt64() });
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var final = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/estoque/produtos/{Id(produto)}"));
        Assert.Equal(["P", "G"], final.GetProperty("skus").EnumerateArray().Select(s => s.GetProperty("tamanho").GetString()));
    }
}
