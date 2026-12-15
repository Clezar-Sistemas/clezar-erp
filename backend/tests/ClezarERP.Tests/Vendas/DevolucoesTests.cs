using ClezarERP.Infra.Services.Comum;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Vendas;

/// <summary>Devolução e troca: peça de volta, a receber abatido, dinheiro devolvido, venda de troca e as recusas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class DevolucoesTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<Loja> LojaAsync(HttpClient c, int saldoP = 10, int saldoM = 5)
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

    private static async Task<int> SaldoAsync(HttpClient c, Guid sku)
    {
        var produtos = await CorpoAsync(await c.GetAsync(U("/api/vendas/produtos")));
        return produtos.EnumerateArray().SelectMany(p => p.GetProperty("tamanhos").EnumerateArray()).Single(t => t.GetProperty("skuId").GetGuid() == sku).GetProperty("saldo").GetInt32();
    }

    private static async Task<decimal> SaldoDaContaAsync(HttpClient c, Guid conta)
    {
        var saldos = await CorpoAsync(await c.GetAsync(U("/api/financeiro/extrato/saldos")));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == conta).GetProperty("saldo").GetDecimal();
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

    private static async Task<decimal> VendidoAsync(HttpClient c) => (await CorpoAsync(await c.GetAsync(U("/api/vendas/totais")))).GetProperty("vendido").GetDecimal();

    [Fact]
    public async Task Devolver_peca_paga_em_dinheiro_volta_ao_estoque_e_tira_da_conta()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 100m)], l.Cliente));

        var depois = await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, l.Conta));

        var devolucao = Assert.Single(depois.GetProperty("devolucoes").EnumerateArray());
        Assert.Equal(("DEV-000001", 50m, 0m, 50m), (devolucao.GetProperty("referencia").GetString(), devolucao.GetProperty("valorDasPecas").GetDecimal(), devolucao.GetProperty("valorAbatido").GetDecimal(), devolucao.GetProperty("valorEstornado").GetDecimal()));
        Assert.Equal(1, depois.GetProperty("itens")[0].GetProperty("devolvida").GetInt32());
        Assert.Equal(9, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(50m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(50m, await VendidoAsync(_ana));
    }

    [Fact]
    public async Task Devolver_peca_no_cartao_abate_o_a_receber_sem_mexer_no_caixa()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Credito, 100m)], l.Cliente));

        var depois = await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, conta: null));

        var titulo = Assert.Single(depois.GetProperty("pagamentos").EnumerateArray());
        Assert.Equal((50m, 48.5m), (titulo.GetProperty("valor").GetDecimal(), titulo.GetProperty("valorLiquido").GetDecimal()));
        Assert.Equal(50m, depois.GetProperty("saldoAReceber").GetDecimal());
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Troca_de_mesmo_valor_gera_a_venda_nova_sem_mover_dinheiro()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)], l.Cliente));

        var depois = await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, conta: null, troca: [Item(l.SkuM, 1)]));

        var devolucao = Assert.Single(depois.GetProperty("devolucoes").EnumerateArray());
        Assert.Equal("VEN-000002", devolucao.GetProperty("vendaDeTrocaReferencia").GetString());
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(50m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(50m, await VendidoAsync(_ana));
        var troca = devolucao.GetProperty("vendaDeTrocaId").GetGuid();
        var cancelar = await _ana.PostAsJsonAsync(U($"/api/vendas/{troca}/cancelar"), new { motivo = "Engano", data = (string?)null });
        Assert.Equal(HttpStatusCode.Conflict, cancelar.StatusCode);
    }

    [Fact]
    public async Task Troca_mais_cara_exige_a_diferenca()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)], l.Cliente));

        var sem = await DevolverAsync(_ana, venda, Devolucao(venda, 1, null, troca: [Item(l.SkuM, 2)]));
        Assert.Equal(HttpStatusCode.BadRequest, sem.StatusCode);
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(9, await SaldoAsync(_ana, l.SkuP));

        await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, null, troca: [Item(l.SkuM, 2)], pagamentos: [Pago(l.Dinheiro, 50m)]));

        Assert.Equal(100m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(3, await SaldoAsync(_ana, l.SkuM));
    }

    [Fact]
    public async Task Devolver_tudo_de_venda_com_desconto_fecha_nos_centavos()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 3)], [Pago(l.Dinheiro, 140m)], l.Cliente, desconto: 10m));

        await DevolvidaAsync(_ana, venda, Devolucao(venda, 1, l.Conta));
        await DevolvidaAsync(_ana, venda, Devolucao(venda, 2, l.Conta));

        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(0m, await VendidoAsync(_ana));
    }

    [Fact]
    public async Task Devolucao_que_nao_vale_e_recusada_sem_gravar_nada()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)], l.Cliente));

        var demais = await DevolverAsync(_ana, venda, Devolucao(venda, 2, l.Conta));
        var semConta = await DevolverAsync(_ana, venda, Devolucao(venda, 1, conta: null));
        var deOutra = await DevolverAsync(_bia, venda, Devolucao(venda, 1, l.Conta));

        Assert.Equal(HttpStatusCode.BadRequest, demais.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, semConta.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, deOutra.StatusCode);
        Assert.Equal(9, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(50m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Editar_a_venda_corrige_cliente_e_observacao_sem_mover_estoque_nem_dinheiro()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)]));
        object Edicao(JsonElement v) => new { clienteId = l.Cliente, data = Hoje, observacao = "era a Ana", versao = v.GetProperty("versao").GetUInt32() };
        var url = U($"/api/vendas/{venda.GetProperty("id").GetGuid()}");

        var resposta = await _ana.PutAsJsonAsync(url, Edicao(venda));

        Assert.True(resposta.StatusCode == HttpStatusCode.OK, await resposta.Content.ReadAsStringAsync());
        var editada = await CorpoAsync(resposta);
        Assert.Equal((l.Cliente, "era a Ana"), (editada.GetProperty("clienteId").GetGuid(), editada.GetProperty("observacao").GetString()));
        Assert.Equal(9, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(50m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PutAsJsonAsync(url, Edicao(venda))).StatusCode);
    }
}
