using ClezarERP.Infra.Services.Comum;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Encomendas;

/// <summary>Pedido, sinal, produção, entrega (que vira venda e leva o sinal), cancelamento, prazos e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class EncomendasTests(PostgresFixture postgres) : IAsyncLifetime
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

    /// <summary>O produto da encomenda (P e M, varejo 50, saldo 10 e 10), um produto de estoque, a conta, o dinheiro e o cliente.</summary>
    private sealed record Loja(Guid SkuP, Guid SkuM, Guid SkuEstoque, Guid Conta, Guid Dinheiro, Guid Cliente);

    private static async Task<Guid[]> ProdutoAsync(HttpClient c, string referencia)
    {
        var marca = await CriarAsync(c, "/api/estoque/marcas", new { nome = Nome("Marca") });
        var grade = await CriarAsync(c, "/api/estoque/grades", new { nome = Nome("Grade"), tamanhos = new[] { new { id = (Guid?)null, nome = "P" }, new { id = (Guid?)null, nome = "M" } } });
        var r = await c.PostAsJsonAsync(U("/api/estoque/produtos"), new
        {
            referencia,
            nome = "Pijama",
            marcaId = marca,
            fechado = false,
            gradeId = grade,
            precoVarejo = 50m,
            precoAtacado = 40m,
            estoqueInicial = new[] { new { tamanho = "P", quantidade = 10 }, new { tamanho = "M", quantidade = 10 } },
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var skus = (await CorpoAsync(r)).GetProperty("skus").EnumerateArray().ToDictionary(s => s.GetProperty("tamanho").GetString()!, s => s.GetProperty("id").GetGuid());
        return [skus["P"], skus["M"]];
    }

    private static async Task<Loja> LojaAsync(HttpClient c)
    {
        var encomendado = await ProdutoAsync(c, Nome("ENC"));
        var deEstoque = await ProdutoAsync(c, Nome("EST"));
        var conta = await CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 0m });
        var dinheiro = await CriarAsync(c, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Dinheiro"), tipo = "Dinheiro", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, contaBancariaId = conta, prazoEmDiasUteis = 0, modo = "TudoJunto", taxas = Array.Empty<object>() });
        var cliente = await CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });
        return new Loja(encomendado[0], encomendado[1], deEstoque[0], conta, dinheiro, cliente);
    }

    private static string Dia(int deslocamento) => RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(deslocamento).ToString("yyyy-MM-dd");

    private static object Pago(Guid meio, decimal valor) => new { meioDePagamentoId = meio, valor, parcelas = 1, bandeira = (string?)null, primeiroVencimento = (string?)null };

    private static object Pedido(Loja l, object[]? itens = null, object[]? pagamentos = null, int previsao = 15, Guid? cliente = null) => new
    {
        clienteId = cliente ?? l.Cliente,
        dataDoPedido = Dia(0),
        previsaoDeEntrega = Dia(previsao),
        itens = itens ?? [new { skuId = l.SkuP, quantidade = 3, precoUnitario = (decimal?)null }, new { skuId = l.SkuM, quantidade = 2, precoUnitario = (decimal?)null }],
        pagamentos = pagamentos ?? [],
        vencimentoDoRestante = (string?)null,
        observacao = (string?)null,
    };

    private static async Task<JsonElement> RegistrarAsync(HttpClient c, object pedido)
    {
        var r = await c.PostAsJsonAsync(U("/api/encomendas"), pedido);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    private static Guid ItemDe(JsonElement encomenda, string tamanho) =>
        encomenda.GetProperty("itens").EnumerateArray().Single(i => i.GetProperty("tamanho").GetString() == tamanho).GetProperty("id").GetGuid();

    private static async Task<JsonElement> ObterAsync(HttpClient c, Guid id) => await CorpoAsync(await c.GetAsync(U($"/api/encomendas/{id}")));

    private static async Task<HttpResponseMessage> FabricarAsync(HttpClient c, Guid id, params (Guid Item, int Quantidade)[] itens) =>
        await c.PostAsJsonAsync(U($"/api/encomendas/{id}/producao"), new { itens = itens.Select(i => new { itemDeEncomendaId = i.Item, quantidade = i.Quantidade }) });

    private static object Entrega(Loja l, (Guid Item, int Quantidade)[] itens, object[]? pagamentos = null, object[]? deEstoque = null, string? vencimento = null) => new
    {
        clienteId = l.Cliente,
        data = Dia(0),
        itens = itens.Select(i => new { itemDeEncomendaId = i.Item, quantidade = i.Quantidade }),
        itensDeEstoque = deEstoque ?? [],
        desconto = 0m,
        pagamentos = pagamentos ?? [],
        vencimentoDoRestante = vencimento,
        observacao = (string?)null,
    };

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

    private static object DoEstoque(Guid sku, int quantidade) => new { skuId = sku, quantidade, precoUnitario = (decimal?)null, doEstoque = true };

    private static object AProduzir(Guid sku, int quantidade) => new { skuId = sku, quantidade, precoUnitario = (decimal?)null, doEstoque = false };

    private static async Task<int> SeparadasAsync(HttpClient c, Guid sku)
    {
        var produtos = await CorpoAsync(await c.GetAsync(U("/api/vendas/produtos")));
        return produtos.EnumerateArray().SelectMany(p => p.GetProperty("tamanhos").EnumerateArray()).Single(t => t.GetProperty("skuId").GetGuid() == sku).GetProperty("reservado").GetInt32();
    }

    private static async Task<HttpResponseMessage> VenderAsync(HttpClient c, Loja l, Guid sku, int quantidade) =>
        await c.PostAsJsonAsync(U("/api/vendas"), new
        {
            clienteId = (Guid?)null,
            data = Dia(0),
            origem = "Balcao",
            tipoDePreco = "Varejo",
            itens = new[] { new { skuId = sku, quantidade, precoUnitario = (decimal?)null, desconto = 0m } },
            desconto = 0m,
            pagamentos = new[] { Pago(l.Dinheiro, quantidade * 50m) },
            observacao = (string?)null,
        });

    [Fact]
    public async Task Item_do_estoque_nasce_pronto_e_separa_a_peca_sem_tirar_do_estoque()
    {
        var l = await LojaAsync(_ana);

        var encomenda = await RegistrarAsync(_ana, Pedido(l, [DoEstoque(l.SkuP, 8)]));

        Assert.Equal("Pronta", encomenda.GetProperty("status").GetString());
        var item = Assert.Single(encomenda.GetProperty("itens").EnumerateArray());
        Assert.True(item.GetProperty("doEstoque").GetBoolean());
        Assert.Equal(8, item.GetProperty("disponivel").GetInt32());
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(8, await SeparadasAsync(_ana, l.SkuP));

        var venda = await VenderAsync(_ana, l, l.SkuP, 3);
        Assert.Equal(HttpStatusCode.Conflict, venda.StatusCode);
        Assert.Contains("8 separadas em encomendas", await venda.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        var outra = await _ana.PostAsJsonAsync(U("/api/encomendas"), Pedido(l, [DoEstoque(l.SkuP, 3)]));
        Assert.Equal(HttpStatusCode.Conflict, outra.StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await VenderAsync(_ana, l, l.SkuP, 2)).StatusCode);
    }

    [Fact]
    public async Task Encomenda_mista_fica_aberta_ate_a_producao_e_o_item_do_estoque_nao_se_fabrica()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [DoEstoque(l.SkuP, 2), AProduzir(l.SkuM, 1)]));
        var id = encomenda.GetProperty("id").GetGuid();

        Assert.Equal("Aberta", encomenda.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), -1))).StatusCode);
        Assert.True((await FabricarAsync(_ana, id, (ItemDe(encomenda, "M"), 1))).IsSuccessStatusCode);
        Assert.Equal("Pronta", (await ObterAsync(_ana, id)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Entregar_a_peca_do_estoque_da_a_saida_e_cancelar_a_venda_volta_a_separar()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [DoEstoque(l.SkuP, 10)]));
        var id = encomenda.GetProperty("id").GetGuid();

        var entrega = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(encomenda, "P"), 4)], [Pago(l.Dinheiro, 200m)]));
        Assert.True(entrega.IsSuccessStatusCode, await entrega.Content.ReadAsStringAsync());

        Assert.Equal(6, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(6, await SeparadasAsync(_ana, l.SkuP));

        var venda = (await CorpoAsync(entrega)).GetProperty("vendaId").GetGuid();
        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{venda}/cancelar"), new { motivo = "Devolveu tudo", data = (string?)null });
        Assert.True(cancelada.IsSuccessStatusCode, await cancelada.Content.ReadAsStringAsync());

        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(10, await SeparadasAsync(_ana, l.SkuP));
        Assert.Equal("Pronta", (await ObterAsync(_ana, id)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task A_venda_de_encomenda_aponta_o_documento_e_o_numero_dela_rastreia_o_estoque()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 4, precoUnitario = (decimal?)null, doEstoque = true }]));
        var entrega = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(encomenda, "P"), 4)], []));
        Assert.True(entrega.IsSuccessStatusCode, await entrega.Content.ReadAsStringAsync());

        var venda = (await CorpoAsync(await _ana.GetAsync(U("/api/vendas")))).GetProperty("itens")[0];
        var documento = Assert.Single(venda.GetProperty("documentos").EnumerateArray());
        Assert.Equal("Encomenda", documento.GetProperty("tipo").GetString());
        Assert.Equal(encomenda.GetProperty("id").GetGuid(), documento.GetProperty("id").GetGuid());
        Assert.Equal(encomenda.GetProperty("referencia").GetString(), documento.GetProperty("referencia").GetString());

        var daEncomenda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas?busca={encomenda.GetProperty("referencia").GetString()}")));
        Assert.Equal(venda.GetProperty("id").GetGuid(), Assert.Single(daEncomenda.GetProperty("itens").EnumerateArray()).GetProperty("id").GetGuid());

        var movimentos = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/movimentacoes?busca={venda.GetProperty("referencia").GetString()}")));
        Assert.Equal(-4, Assert.Single(movimentos.GetProperty("itens").EnumerateArray()).GetProperty("quantidade").GetInt32());
    }

    [Fact]
    public async Task Cancelar_a_encomenda_libera_a_peca_separada_sem_dar_entrada_em_estoque()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [DoEstoque(l.SkuP, 4)]));

        var r = await _ana.PostAsJsonAsync(U($"/api/encomendas/{encomenda.GetProperty("id").GetGuid()}/cancelar"), new { motivo = "Cliente desistiu", data = (string?)null, gerarEstoque = true });
        Assert.True(r.IsSuccessStatusCode, await r.Content.ReadAsStringAsync());

        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(0, await SeparadasAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Pedido_sem_sinal_gera_o_a_receber_na_previsao_e_nao_mexe_no_estoque()
    {
        var l = await LojaAsync(_ana);

        var encomenda = await RegistrarAsync(_ana, Pedido(l));

        Assert.Equal("ENC-000001", encomenda.GetProperty("referencia").GetString());
        Assert.Equal(("Aberta", 250m, 0m), (encomenda.GetProperty("status").GetString(), encomenda.GetProperty("total").GetDecimal(), encomenda.GetProperty("recebido").GetDecimal()));
        var recebivel = Assert.Single(encomenda.GetProperty("recebiveis").EnumerateArray());
        Assert.Equal((250m, Dia(15)), (recebivel.GetProperty("valor").GetDecimal(), recebivel.GetProperty("vencimento").GetString()));
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuM));
    }

    [Fact]
    public async Task Sinal_em_dinheiro_entra_na_hora_na_conta_e_o_resto_fica_a_receber()
    {
        var l = await LojaAsync(_ana);

        var encomenda = await RegistrarAsync(_ana, Pedido(l, pagamentos: [Pago(l.Dinheiro, 100m)]));

        Assert.Equal(100m, encomenda.GetProperty("recebido").GetDecimal());
        Assert.Equal([100m, 150m], encomenda.GetProperty("recebiveis").EnumerateArray().Select(r => r.GetProperty("valor").GetDecimal()));
        Assert.Equal(100m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Pagamento_total_nao_deixa_restante()
    {
        var l = await LojaAsync(_ana);

        var encomenda = await RegistrarAsync(_ana, Pedido(l, pagamentos: [Pago(l.Dinheiro, 250m)]));

        Assert.Single(encomenda.GetProperty("recebiveis").EnumerateArray());
        Assert.Equal(250m, encomenda.GetProperty("recebido").GetDecimal());
    }

    [Theory]
    [InlineData("semItens")]
    [InlineData("quantidadeZero")]
    [InlineData("sinalAcimaDoTotal")]
    [InlineData("previsaoAntesDoPedido")]
    [InlineData("clienteInexistente")]
    public async Task Dados_invalidos_voltam_400_e_nada_e_gravado(string caso)
    {
        var l = await LojaAsync(_ana);
        object corpo = caso switch
        {
            "semItens" => Pedido(l, itens: []),
            "quantidadeZero" => Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 0, precoUnitario = (decimal?)null }]),
            "sinalAcimaDoTotal" => Pedido(l, pagamentos: [Pago(l.Dinheiro, 300m)]),
            "previsaoAntesDoPedido" => Pedido(l, previsao: -3),
            _ => Pedido(l, cliente: Guid.NewGuid()),
        };

        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas"), corpo);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/encomendas")))).GetProperty("total").GetInt32());
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Colocar_em_producao_muda_o_status_sem_peca_pronta_e_se_desfaz()
    {
        var l = await LojaAsync(_ana);
        var id = (await RegistrarAsync(_ana, Pedido(l))).GetProperty("id").GetGuid();

        var iniciada = await CorpoAsync(await _ana.PostAsync(U($"/api/encomendas/{id}/iniciar-producao"), null));
        var repetida = await _ana.PostAsync(U($"/api/encomendas/{id}/iniciar-producao"), null);
        var desfeita = await CorpoAsync(await _ana.PostAsync(U($"/api/encomendas/{id}/desfazer-producao"), null));
        var deOutra = await _bia.PostAsync(U($"/api/encomendas/{id}/iniciar-producao"), null);

        Assert.Equal(("EmProducao", Dia(0)), (iniciada.GetProperty("status").GetString(), iniciada.GetProperty("producaoIniciadaEm").GetString()));
        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
        Assert.Equal("Aberta", desfeita.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NotFound, deOutra.StatusCode);
    }

    [Fact]
    public async Task Com_peca_fabricada_nao_se_desfaz_o_inicio_da_producao()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l));
        var id = encomenda.GetProperty("id").GetGuid();
        await _ana.PostAsync(U($"/api/encomendas/{id}/iniciar-producao"), null);
        await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 1));

        var r = await _ana.PostAsync(U($"/api/encomendas/{id}/desfazer-producao"), null);

        Assert.Equal(HttpStatusCode.Conflict, r.StatusCode);
    }

    [Fact]
    public async Task Producao_soma_por_item_e_o_status_acompanha()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l));
        var id = encomenda.GetProperty("id").GetGuid();

        var parcial = await CorpoAsync(await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 2)));
        Assert.Equal("EmProducao", parcial.GetProperty("status").GetString());

        var tudo = await CorpoAsync(await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 1), (ItemDe(encomenda, "M"), 2)));
        Assert.Equal("Pronta", tudo.GetProperty("status").GetString());
        Assert.Equal([3, 2], tudo.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("fabricada").GetInt32()));
        Assert.Contains("pronta", tudo.GetProperty("mensagemParaOCliente").GetString()!, StringComparison.Ordinal);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Producao_que_passa_do_pedido_ou_abaixo_do_entregue_e_recusada()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");

        Assert.Equal(HttpStatusCode.BadRequest, (await FabricarAsync(_ana, id, (p, 4))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await FabricarAsync(_ana, id, (p, -1))).StatusCode);

        await FabricarAsync(_ana, id, (p, 3));
        await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)], [Pago(l.Dinheiro, 100m)]));
        Assert.Equal(HttpStatusCode.BadRequest, (await FabricarAsync(_ana, id, (p, -2))).StatusCode);
    }

    [Fact]
    public async Task Entrega_parcial_vira_venda_das_pecas_e_o_sinal_fica_na_encomenda_quando_nao_cabe()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, pagamentos: [Pago(l.Dinheiro, 100m)]));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");
        await FabricarAsync(_ana, id, (p, 3));

        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)], [Pago(l.Dinheiro, 100m)]));

        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{(await CorpoAsync(resposta)).GetProperty("vendaId").GetGuid()}")));
        Assert.Equal(("Encomenda", 100m), (venda.GetProperty("origem").GetString(), venda.GetProperty("total").GetDecimal()));
        Assert.Equal("Encomenda", venda.GetProperty("itens")[0].GetProperty("origem").GetString());
        // A encomenda todo (250) é maior que a venda (100): o sinal fica na encomenda para a próxima entrega.
        var depois = await ObterAsync(_ana, id);
        Assert.Equal(("EmProducao", 2), (depois.GetProperty("status").GetString(), depois.GetProperty("itens").EnumerateArray().Single(i => i.GetProperty("tamanho").GetString() == "P").GetProperty("entregue").GetInt32()));
        Assert.Equal(2, depois.GetProperty("recebiveis").GetArrayLength());
        Assert.Equal(1, Assert.Single(depois.GetProperty("entregas").EnumerateArray()).GetProperty("pecas").GetInt32() - 1);
        // O estoque não mexe: as peças eram da encomenda.
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(200m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Entrega_total_leva_os_recebiveis_para_a_venda_e_nao_cobra_o_sinal_de_novo()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 2, precoUnitario = (decimal?)null }], pagamentos: [Pago(l.Dinheiro, 100m)]));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");
        await FabricarAsync(_ana, id, (p, 2));
        Assert.Equal(100m, await SaldoDaContaAsync(_ana, l.Conta));

        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)]));

        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        var vendaId = (await CorpoAsync(resposta)).GetProperty("vendaId").GetGuid();
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{vendaId}")));
        var pagamento = Assert.Single(venda.GetProperty("pagamentos").EnumerateArray());
        Assert.Equal(("Quitado", 100m), (pagamento.GetProperty("status").GetString(), pagamento.GetProperty("valor").GetDecimal()));
        var depois = await ObterAsync(_ana, id);
        Assert.Equal("Entregue", depois.GetProperty("status").GetString());
        Assert.Equal(0, depois.GetProperty("recebiveis").GetArrayLength());
        Assert.Equal(100m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Entrega_consolida_peca_de_encomenda_e_de_estoque_e_so_a_de_estoque_sai_do_saldo()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 2, precoUnitario = (decimal?)null }]));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");
        await FabricarAsync(_ana, id, (p, 2));

        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)], [Pago(l.Dinheiro, 30m)], [new { skuId = l.SkuEstoque, quantidade = 1, precoUnitario = (decimal?)null, desconto = 20m }]));

        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        var vendaId = (await CorpoAsync(resposta)).GetProperty("vendaId").GetGuid();
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{vendaId}")));
        // 2 × 50 da encomenda + 1 × 50 do estoque com 20 de desconto = 130; o a receber da encomenda (100) vai para a venda e só os 30 do estoque são pagos agora.
        Assert.Equal(130m, venda.GetProperty("total").GetDecimal());
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(9, await SaldoAsync(_ana, l.SkuEstoque));
    }

    [Fact]
    public async Task Entrega_acima_do_fabricado_ou_de_encomenda_cancelada_e_recusada()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");
        await FabricarAsync(_ana, id, (p, 1));
        var acima = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)], [Pago(l.Dinheiro, 100m)]));
        var cruzada = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 1)], [Pago(l.Dinheiro, 50m)]));

        Assert.Equal(HttpStatusCode.BadRequest, acima.StatusCode);
        Assert.Equal(HttpStatusCode.Created, cruzada.StatusCode);

        var segunda = await RegistrarAsync(_ana, Pedido(l));
        await _ana.PostAsJsonAsync(U($"/api/encomendas/{segunda.GetProperty("id").GetGuid()}/cancelar"), new { motivo = "Desistiu", gerarEstoque = false });
        var cancelada = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(segunda, "P"), 1)], [Pago(l.Dinheiro, 50m)]));
        Assert.Equal(HttpStatusCode.Conflict, cancelada.StatusCode);
    }

    [Fact]
    public async Task Entrega_leva_encomendas_de_clientes_diferentes_numa_venda_de_quem_retira_e_leva_os_recebiveis_de_cada_uma()
    {
        var l = await LojaAsync(_ana);
        var outro = await CriarAsync(_ana, "/api/vendas/clientes", new { nome = Nome("Quem retira") });
        // A do cliente da loja tem sinal de R$ 50; a do outro, nenhum.
        var daAna = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 1, precoUnitario = (decimal?)null }], pagamentos: [Pago(l.Dinheiro, 50m)]));
        var doOutro = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 1, precoUnitario = (decimal?)null }], cliente: outro));
        var pA = ItemDe(daAna, "P");
        var pB = ItemDe(doOutro, "P");
        await FabricarAsync(_ana, daAna.GetProperty("id").GetGuid(), (pA, 1));
        await FabricarAsync(_ana, doOutro.GetProperty("id").GetGuid(), (pB, 1));

        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), new { clienteId = outro, data = Dia(0), itens = new[] { new { itemDeEncomendaId = pA, quantidade = 1 }, new { itemDeEncomendaId = pB, quantidade = 1 } }, itensDeEstoque = Array.Empty<object>(), desconto = 0m, pagamentos = Array.Empty<object>(), vencimentoDoRestante = (string?)null, observacao = (string?)null });

        Assert.True(resposta.StatusCode == HttpStatusCode.Created, await resposta.Content.ReadAsStringAsync());
        var corpo = await CorpoAsync(resposta);
        Assert.Equal(2, corpo.GetProperty("encomendas").GetArrayLength());
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{corpo.GetProperty("vendaId").GetGuid()}")));
        // 2 peças de R$ 50 = R$ 100. Os recebíveis das duas encomendas passam para a venda: o sinal de R$ 50 (quitado) e o restante de R$ 50 da outra (em aberto).
        Assert.Equal(100m, venda.GetProperty("total").GetDecimal());
        Assert.Equal(outro, venda.GetProperty("clienteId").GetGuid());
        Assert.Equal(["Aberto", "Quitado"], venda.GetProperty("pagamentos").EnumerateArray().Select(p => p.GetProperty("status").GetString()!).Order().ToArray());
        Assert.Equal("Entregue", (await ObterAsync(_ana, daAna.GetProperty("id").GetGuid())).GetProperty("status").GetString());
        Assert.Equal("Entregue", (await ObterAsync(_ana, doOutro.GetProperty("id").GetGuid())).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Cancelar_a_venda_de_varios_clientes_devolve_as_pecas_a_cada_encomenda()
    {
        var l = await LojaAsync(_ana);
        var outro = await CriarAsync(_ana, "/api/vendas/clientes", new { nome = Nome("Quem retira 2") });
        var daAna = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 1, precoUnitario = (decimal?)null }]));
        var doOutro = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 1, precoUnitario = (decimal?)null }], cliente: outro));
        var pA = ItemDe(daAna, "P");
        var pB = ItemDe(doOutro, "P");
        await FabricarAsync(_ana, daAna.GetProperty("id").GetGuid(), (pA, 1));
        await FabricarAsync(_ana, doOutro.GetProperty("id").GetGuid(), (pB, 1));
        var respostaDaEntrega = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), new { clienteId = outro, data = Dia(0), itens = new[] { new { itemDeEncomendaId = pA, quantidade = 1 }, new { itemDeEncomendaId = pB, quantidade = 1 } }, itensDeEstoque = Array.Empty<object>(), desconto = 0m, pagamentos = Array.Empty<object>(), vencimentoDoRestante = (string?)null, observacao = (string?)null });
        Assert.True(respostaDaEntrega.StatusCode == HttpStatusCode.Created, await respostaDaEntrega.Content.ReadAsStringAsync());
        var entrega = await CorpoAsync(respostaDaEntrega);

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{entrega.GetProperty("vendaId").GetGuid()}/cancelar"), new { motivo = "Entrega errada" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        Assert.Equal("Pronta", (await ObterAsync(_ana, daAna.GetProperty("id").GetGuid())).GetProperty("status").GetString());
        Assert.Equal("Pronta", (await ObterAsync(_ana, doOutro.GetProperty("id").GetGuid())).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Devolver_peca_entregue_para_a_encomenda_a_deixa_pronta_de_novo_sem_entrar_no_estoque()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, itens: [AProduzir(l.SkuP, 1)]));
        var id = encomenda.GetProperty("id").GetGuid();
        await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 1));
        var resposta = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(encomenda, "P"), 1)], vencimento: Dia(30)));
        Assert.True(resposta.StatusCode == HttpStatusCode.Created, await resposta.Content.ReadAsStringAsync());
        var entrega = await CorpoAsync(resposta);
        var vendaId = entrega.GetProperty("vendaId").GetGuid();
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{vendaId}")));
        var antes = await SaldoAsync(_ana, l.SkuP);

        var r = await _ana.PostAsJsonAsync(U($"/api/vendas/{vendaId}/devolucoes"), new
        {
            motivo = "Ajustar a barra",
            itens = new[] { new { itemDeVendaId = venda.GetProperty("itens")[0].GetProperty("id").GetGuid(), quantidade = 1 } },
            voltarParaEncomenda = true,
            troca = Array.Empty<object>(),
            pagamentos = Array.Empty<object>(),
            contaBancariaId = l.Conta,
        });

        Assert.True(r.StatusCode == HttpStatusCode.OK, await r.Content.ReadAsStringAsync());
        var depois = await ObterAsync(_ana, id);
        Assert.Equal(("Pronta", 0), (depois.GetProperty("status").GetString(), depois.GetProperty("itens")[0].GetProperty("entregue").GetInt32()));
        Assert.Equal(antes, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Cancelar_a_venda_da_entrega_devolve_as_pecas_a_encomenda_e_estorna_o_recebido()
    {
        var l = await LojaAsync(_ana);
        // O sinal cobre tudo: a entrega leva o recebível (já quitado) para a venda e não cobra nada de novo.
        var encomenda = await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuP, quantidade = 2, precoUnitario = (decimal?)null }], pagamentos: [Pago(l.Dinheiro, 100m)]));
        var id = encomenda.GetProperty("id").GetGuid();
        var p = ItemDe(encomenda, "P");
        await FabricarAsync(_ana, id, (p, 2));
        var entrega = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(p, 2)])));
        var vendaId = entrega.GetProperty("vendaId").GetGuid();
        Assert.Equal("Entregue", (await ObterAsync(_ana, id)).GetProperty("status").GetString());
        Assert.Equal(100m, await SaldoDaContaAsync(_ana, l.Conta));

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{vendaId}/cancelar"), new { motivo = "Entrega errada" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var depois = await ObterAsync(_ana, id);
        Assert.Equal("Pronta", depois.GetProperty("status").GetString());
        Assert.Equal(0, depois.GetProperty("itens")[0].GetProperty("entregue").GetInt32());
        Assert.True(Assert.Single(depois.GetProperty("entregas").EnumerateArray()).GetProperty("cancelada").GetBoolean());
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Cancelar_a_encomenda_cancela_o_a_receber_estorna_o_sinal_e_pode_gerar_estoque()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, pagamentos: [Pago(l.Dinheiro, 100m)]));
        var id = encomenda.GetProperty("id").GetGuid();
        await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 3), (ItemDe(encomenda, "M"), 1));

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/encomendas/{id}/cancelar"), new { motivo = "Cliente desistiu", gerarEstoque = true });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var corpo = await CorpoAsync(cancelada);
        Assert.Equal(("Cancelada", 0m), (corpo.GetProperty("status").GetString(), corpo.GetProperty("recebido").GetDecimal()));
        Assert.All(corpo.GetProperty("recebiveis").EnumerateArray(), r => Assert.Equal("Cancelado", r.GetProperty("status").GetString()));
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
        Assert.Equal(13, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(11, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/encomendas/{id}/cancelar"), new { motivo = "De novo", gerarEstoque = false })).StatusCode);
    }

    [Fact]
    public async Task Cancelar_sem_gerar_estoque_descarta_o_fabricado_e_com_entrega_e_recusado()
    {
        var l = await LojaAsync(_ana);
        var primeira = await RegistrarAsync(_ana, Pedido(l));
        await FabricarAsync(_ana, primeira.GetProperty("id").GetGuid(), (ItemDe(primeira, "P"), 3));
        await _ana.PostAsJsonAsync(U($"/api/encomendas/{primeira.GetProperty("id").GetGuid()}/cancelar"), new { motivo = "Descartar", gerarEstoque = false });
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/encomendas/{primeira.GetProperty("id").GetGuid()}/cancelar"), new { motivo = " ", gerarEstoque = false })).StatusCode);

        var segunda = await RegistrarAsync(_ana, Pedido(l));
        var id = segunda.GetProperty("id").GetGuid();
        await FabricarAsync(_ana, id, (ItemDe(segunda, "P"), 1));
        await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(segunda, "P"), 1)], [Pago(l.Dinheiro, 50m)]));

        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/encomendas/{id}/cancelar"), new { motivo = "Tarde demais", gerarEstoque = false })).StatusCode);
    }

    [Fact]
    public async Task Lista_busca_pelo_numero_filtra_por_prazo_e_totaliza()
    {
        var l = await LojaAsync(_ana);
        var atrasada = await _ana.PostAsJsonAsync(U("/api/encomendas"), new { clienteId = l.Cliente, dataDoPedido = Dia(-20), previsaoDeEntrega = Dia(-2), itens = new[] { new { skuId = l.SkuP, quantidade = 2, precoUnitario = (decimal?)null } }, pagamentos = Array.Empty<object>(), vencimentoDoRestante = (string?)null, observacao = (string?)null });
        Assert.Equal(HttpStatusCode.Created, atrasada.StatusCode);
        await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuM, quantidade = 1, precoUnitario = (decimal?)null }], previsao: 2));
        await RegistrarAsync(_ana, Pedido(l, itens: [new { skuId = l.SkuM, quantidade = 1, precoUnitario = (decimal?)null }], previsao: 30));

        var porNumero = await CorpoAsync(await _ana.GetAsync(U("/api/encomendas?busca=ENC-000001")));
        var atrasadas = await CorpoAsync(await _ana.GetAsync(U("/api/encomendas?filtro=prazo:atrasada")));
        var proximas = await CorpoAsync(await _ana.GetAsync(U("/api/encomendas?filtro=prazo:proxima")));
        var totais = await CorpoAsync(await _ana.GetAsync(U("/api/encomendas/totais")));

        Assert.Equal("ENC-000001", Assert.Single(porNumero.GetProperty("itens").EnumerateArray()).GetProperty("referencia").GetString());
        Assert.Equal("Atrasada", Assert.Single(atrasadas.GetProperty("itens").EnumerateArray()).GetProperty("prazo").GetString());
        Assert.Equal("Proxima", Assert.Single(proximas.GetProperty("itens").EnumerateArray()).GetProperty("prazo").GetString());
        Assert.Equal((3, 1, 1, 4, 200m), (totais.GetProperty("emAndamento").GetInt32(), totais.GetProperty("atrasadas").GetInt32(), totais.GetProperty("proximas").GetInt32(), totais.GetProperty("pecasAEntregar").GetInt32(), totais.GetProperty("valorAEntregar").GetDecimal()));
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_mexe_na_encomenda_da_outra()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l));
        var id = encomenda.GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/encomendas/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await FabricarAsync(_bia, id, (ItemDe(encomenda, "P"), 1))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/encomendas/{id}/cancelar"), new { motivo = "Intrusa", gerarEstoque = false })).StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/encomendas")))).GetProperty("total").GetInt32());

        var daBia = await LojaAsync(_bia);
        var cruzada = await _bia.PostAsJsonAsync(U("/api/encomendas"), Pedido(daBia, itens: [new { skuId = l.SkuP, quantidade = 1, precoUnitario = (decimal?)null }]));
        Assert.Equal(HttpStatusCode.BadRequest, cruzada.StatusCode);
    }

    private static object SobMedida(string descricao, int quantidade, decimal? preco = 90m) =>
        new { skuId = (Guid?)null, quantidade, precoUnitario = preco, doEstoque = false, descricao, tamanho = "Sob medida 52", observacao = "tecido da cliente" };

    [Fact]
    public async Task Peca_sob_medida_se_fabrica_e_entrega_sem_mexer_no_estoque()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [SobMedida("Pijama no tecido da cliente", 2)]));
        var id = encomenda.GetProperty("id").GetGuid();
        var item = Assert.Single(encomenda.GetProperty("itens").EnumerateArray());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("skuId").ValueKind);
        Assert.Equal(("Pijama no tecido da cliente", "Sob medida 52", "tecido da cliente"), (item.GetProperty("produto").GetString(), item.GetProperty("tamanho").GetString(), item.GetProperty("observacao").GetString()));
        Assert.Equal(180m, encomenda.GetProperty("total").GetDecimal());

        var editada = await CorpoAsync(await EditarAsync(_ana, l, encomenda, [SobMedida("Pijama no tecido da cliente", 3)]));
        var itemId = Assert.Single(editada.GetProperty("itens").EnumerateArray()).GetProperty("id").GetGuid();
        Assert.Equal(item.GetProperty("id").GetGuid(), itemId);

        Assert.True((await FabricarAsync(_ana, id, (itemId, 3))).IsSuccessStatusCode);
        var entrega = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(itemId, 3)]));
        Assert.True(entrega.IsSuccessStatusCode, await entrega.Content.ReadAsStringAsync());
        var vendaId = (await CorpoAsync(entrega)).GetProperty("vendaId").GetGuid();
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{vendaId}")));
        Assert.Equal("Pijama no tecido da cliente", Assert.Single(venda.GetProperty("itens").EnumerateArray()).GetProperty("produto").GetString());

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{vendaId}/cancelar"), new { motivo = "Teste de cancelamento" });
        Assert.True(cancelada.IsSuccessStatusCode, await cancelada.Content.ReadAsStringAsync());
        Assert.Equal(3, Assert.Single((await ObterAsync(_ana, id)).GetProperty("itens").EnumerateArray()).GetProperty("disponivel").GetInt32());
    }

    [Fact]
    public async Task Peca_sob_medida_pede_descricao_e_preco()
    {
        var l = await LojaAsync(_ana);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/encomendas"), Pedido(l, [SobMedida("", 1)]))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/encomendas"), Pedido(l, [SobMedida("Tecido próprio", 1, null)]))).StatusCode);
    }

    private static async Task<HttpResponseMessage> EditarAsync(HttpClient c, Loja l, JsonElement encomenda, object[] itens, int previsao = 15) =>
        await c.PutAsJsonAsync(U($"/api/encomendas/{encomenda.GetProperty("id").GetGuid()}"), new
        {
            clienteId = l.Cliente,
            dataDoPedido = Dia(0),
            previsaoDeEntrega = Dia(previsao),
            itens,
            vencimentoDaDiferenca = (string?)null,
            observacao = "corrigida",
            versao = encomenda.GetProperty("versao").GetUInt32(),
        });

    private static decimal AReceber(JsonElement encomenda) =>
        encomenda.GetProperty("recebiveis").EnumerateArray().Where(r => r.GetProperty("status").GetString() != "Cancelado").Sum(r => r.GetProperty("valor").GetDecimal());

    [Fact]
    public async Task Editar_a_encomenda_ajusta_o_que_ha_a_receber_sem_mexer_no_sinal()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [AProduzir(l.SkuP, 4)], [Pago(l.Dinheiro, 80m)]));

        var maior = await EditarAsync(_ana, l, encomenda, [AProduzir(l.SkuP, 6)]);
        Assert.True(maior.StatusCode == HttpStatusCode.OK, await maior.Content.ReadAsStringAsync());
        var comMais = await CorpoAsync(maior);
        Assert.Equal((300m, 300m, 80m), (comMais.GetProperty("total").GetDecimal(), AReceber(comMais), comMais.GetProperty("recebido").GetDecimal()));

        var menor = await CorpoAsync(await EditarAsync(_ana, l, comMais, [AProduzir(l.SkuP, 2)]));
        Assert.Equal((100m, 100m, 80m), (menor.GetProperty("total").GetDecimal(), AReceber(menor), menor.GetProperty("recebido").GetDecimal()));

        var abaixoDoSinal = await EditarAsync(_ana, l, menor, [AProduzir(l.SkuP, 1)]);
        Assert.Equal(HttpStatusCode.Conflict, abaixoDoSinal.StatusCode);
        Assert.Equal(100m, (await ObterAsync(_ana, encomenda.GetProperty("id").GetGuid())).GetProperty("total").GetDecimal());
    }

    [Fact]
    public async Task Edicao_nao_fica_abaixo_do_fabricado_e_com_entrega_so_muda_previsao_e_observacao()
    {
        var l = await LojaAsync(_ana);
        var encomenda = await RegistrarAsync(_ana, Pedido(l, [AProduzir(l.SkuP, 4)]));
        var id = encomenda.GetProperty("id").GetGuid();
        await FabricarAsync(_ana, id, (ItemDe(encomenda, "P"), 3));

        var abaixo = await EditarAsync(_ana, l, await ObterAsync(_ana, id), [AProduzir(l.SkuP, 2)]);
        Assert.Equal(HttpStatusCode.BadRequest, abaixo.StatusCode);

        var entrega = await _ana.PostAsJsonAsync(U("/api/encomendas/entregas"), Entrega(l, [(ItemDe(encomenda, "P"), 1)], vencimento: Dia(30)));
        Assert.True(entrega.StatusCode == HttpStatusCode.Created, await entrega.Content.ReadAsStringAsync());
        var entregue = await ObterAsync(_ana, id);
        Assert.Equal(HttpStatusCode.Conflict, (await EditarAsync(_ana, l, entregue, [AProduzir(l.SkuP, 5)])).StatusCode);
        var soPrevisao = await EditarAsync(_ana, l, entregue, [new { skuId = l.SkuP, quantidade = 4, precoUnitario = (decimal?)null, doEstoque = false }], previsao: 40);
        Assert.True(soPrevisao.StatusCode == HttpStatusCode.OK, await soPrevisao.Content.ReadAsStringAsync());
        Assert.Equal(Dia(40), (await CorpoAsync(soPrevisao)).GetProperty("previsaoDeEntrega").GetString());
    }
}
