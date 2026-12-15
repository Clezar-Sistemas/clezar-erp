using ClezarERP.Infra.Services.Comum;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Vendas;

/// <summary>Os números de gestão: margem pelo custo do dia da venda, resumo do período e posição do estoque.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class RelatoriosDeVendasTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _ana = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
        _bia = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static string Nome(string prefixo) => $"{prefixo} {Guid.NewGuid():N}"[..20];

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<Guid> CriarAsync(HttpClient c, string url, object corpo)
    {
        var r = await c.PostAsJsonAsync(U(url), corpo);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    /// <summary>O que cada teste precisa: um produto P/M com saldo 10 e 5 (preço 50 e atacado 40), a conta, o dinheiro e o crédito.</summary>
    private sealed record Loja(Guid SkuP, Guid SkuM, Guid Conta, Guid Dinheiro, Guid Credito, Guid Cliente, string Referencia);

    private static async Task<Loja> LojaAsync(HttpClient c, int saldoP = 10, int saldoM = 5, decimal? custo = 20m)
    {
        var referencia = Nome("REF");
        var marca = await CriarAsync(c, "/api/estoque/marcas", new { nome = Nome("Marca") });
        var grade = await CriarAsync(c, "/api/estoque/grades", new { nome = Nome("Grade"), tamanhos = new[] { new { id = (Guid?)null, nome = "P" }, new { id = (Guid?)null, nome = "M" } } });
        var produto = await c.PostAsJsonAsync(U("/api/estoque/produtos"), new
        {
            referencia,
            nome = "Pijama",
            marcaId = marca,
            fechado = false,
            gradeId = grade,
            custo,
            precoVarejo = 50m,
            precoAtacado = 40m,
            estoqueInicial = new[] { new { tamanho = "P", quantidade = saldoP }, new { tamanho = "M", quantidade = saldoM } },
        });
        Assert.Equal(HttpStatusCode.Created, produto.StatusCode);
        var skus = (await CorpoAsync(produto)).GetProperty("skus").EnumerateArray().ToDictionary(s => s.GetProperty("tamanho").GetString()!, s => s.GetProperty("id").GetGuid());

        var conta = await CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 0m });
        var dinheiro = await CriarAsync(c, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Dinheiro"), tipo = "Dinheiro", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, contaBancariaId = conta, prazoEmDiasUteis = 0, modo = "TudoJunto", taxas = Array.Empty<object>() });
        var credito = await CriarAsync(c, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Crédito"),
            tipo = "CartaoDeCredito",
            aceitaParcelas = true,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            contaBancariaId = conta,
            prazoEmDiasUteis = 1,
            modo = "TudoJunto",
            taxas = new[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 3m }, new { bandeira = "Qualquer", parcelas = 2, taxaPercentual = 5m } },
        });
        var cliente = await CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });
        return new Loja(skus["P"], skus["M"], conta, dinheiro, credito, cliente, referencia);
    }

    private static string Hoje => RelogioDoBrasil.Instancia.GetLocalNow().DateTime.ToString("yyyy-MM-dd");

    private static object Venda(Loja l, object[] itens, object[] pagamentos, Guid? cliente = null, decimal desconto = 0m, string tipoDePreco = "Varejo") => new
    {
        clienteId = cliente,
        data = Hoje,
        origem = "Balcao",
        tipoDePreco,
        itens,
        desconto,
        pagamentos,
        observacao = (string?)null,
    };

    private static object Item(Guid sku, int quantidade, decimal? preco = null, decimal desconto = 0m) => new { skuId = sku, quantidade, precoUnitario = preco, desconto };

    private static object Pago(Guid meio, decimal valor, int parcelas = 1) => new { meioDePagamentoId = meio, valor, parcelas, bandeira = (string?)null, primeiroVencimento = (string?)null };

    private static async Task<JsonElement> RegistrarAsync(HttpClient c, object venda)
    {
        var r = await c.PostAsJsonAsync(U("/api/vendas"), venda);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    private static object Devolucao(JsonElement venda, int quantidade, Guid? conta, object[]? troca = null, object[]? pagamentos = null, int item = 0) => new
    {
        data = (string?)null,
        motivo = "Não serviu",
        itens = new[] { new { itemDeVendaId = venda.GetProperty("itens")[item].GetProperty("id").GetGuid(), quantidade } },
        voltarParaEncomenda = false,
        troca = troca ?? [],
        pagamentos = pagamentos ?? [],
        contaBancariaId = conta,
    };

    private static Task<HttpResponseMessage> DevolverAsync(HttpClient c, JsonElement venda, object devolucao) =>
        c.PostAsJsonAsync(U($"/api/vendas/{venda.GetProperty("id").GetGuid()}/devolucoes"), devolucao);

    private static async Task<JsonElement> DevolvidaAsync(HttpClient c, JsonElement venda, object devolucao)
    {
        var r = await DevolverAsync(c, venda, devolucao);
        Assert.True(r.StatusCode == HttpStatusCode.OK, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    [Fact]
    public async Task Margem_reparte_o_desconto_da_venda_e_abate_o_que_voltou()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 90m)], l.Cliente, desconto: 10m));
        await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, l.Conta));

        var relatorio = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/por-produto")));

        var linha = Assert.Single(relatorio.GetProperty("produtos").EnumerateArray());
        Assert.Equal((1, 45m, 20m, 25m), (linha.GetProperty("pecas").GetInt32(), linha.GetProperty("total").GetDecimal(), linha.GetProperty("custo").GetDecimal(), linha.GetProperty("margem").GetDecimal()));
        Assert.Equal((25m, 0), (relatorio.GetProperty("margem").GetDecimal(), relatorio.GetProperty("produtosSemCusto").GetInt32()));
    }

    [Fact]
    public async Task Produto_sem_custo_fica_sem_margem()
    {
        var l = await LojaAsync(_ana, custo: null);
        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)]));

        var relatorio = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/por-produto")));

        Assert.Equal(JsonValueKind.Null, relatorio.GetProperty("produtos")[0].GetProperty("margem").ValueKind);
        Assert.Equal((0m, 1), (relatorio.GetProperty("margem").GetDecimal(), relatorio.GetProperty("produtosSemCusto").GetInt32()));
    }

    [Fact]
    public async Task Resumo_soma_por_dia_cliente_e_meio_sem_o_devolvido_e_so_da_propria_empresa()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Credito, 100m)], l.Cliente));
        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuM, 1)], [Pago(l.Dinheiro, 50m)]));
        await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, conta: null));

        var resumo = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/resumo")));

        Assert.Equal((2, 100m, 50m), (resumo.GetProperty("vendas").GetInt32(), resumo.GetProperty("total").GetDecimal(), resumo.GetProperty("ticketMedio").GetDecimal()));
        Assert.Equal(100m, Assert.Single(resumo.GetProperty("porDia").EnumerateArray()).GetProperty("total").GetDecimal());
        Assert.Equal(2, resumo.GetProperty("porCliente").GetArrayLength());
        Assert.Equal([50m, 50m], resumo.GetProperty("porMeio").EnumerateArray().Select(m => m.GetProperty("total").GetDecimal()));
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/vendas/resumo")))).GetProperty("vendas").GetInt32());
    }

    [Fact]
    public async Task Posicao_do_estoque_vale_ao_custo_e_no_varejo()
    {
        var l = await LojaAsync(_ana);
        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)]));

        var posicao = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/posicao")));

        Assert.Equal((14, 280m, 700m), (posicao.GetProperty("pecas").GetInt32(), posicao.GetProperty("valorAoCusto").GetDecimal(), posicao.GetProperty("valorNoVarejo").GetDecimal()));
        var linha = Assert.Single(posicao.GetProperty("produtos").EnumerateArray());
        Assert.Equal((Hoje, 0), (linha.GetProperty("ultimaVenda").GetString(), linha.GetProperty("diasSemVender").GetInt32()));
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/estoque/posicao")))).GetProperty("pecas").GetInt32());
    }
}
