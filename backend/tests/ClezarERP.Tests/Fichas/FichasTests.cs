using ClezarERP.Infra.Services.Comum;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Fichas;

/// <summary>Remessa, acerto, cancelamento e consultas das fichas de consignação: estoque, venda do acerto, saldo mantido e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class FichasTests(PostgresFixture postgres) : IAsyncLifetime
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

    /// <summary>Um produto P/M (saldo 10 e 5, atacado 40), dois outros SKUs de um segundo produto, a conta e o dinheiro, e o revendedor.</summary>
    private sealed record Loja(Guid SkuP, Guid SkuM, Guid SkuOutro, Guid Conta, Guid Dinheiro, Guid Revendedor);

    private static async Task<Guid[]> ProdutoAsync(HttpClient c, string referencia, int saldoP, int saldoM)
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
            estoqueInicial = new[] { new { tamanho = "P", quantidade = saldoP }, new { tamanho = "M", quantidade = saldoM } },
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var skus = (await CorpoAsync(r)).GetProperty("skus").EnumerateArray().ToDictionary(s => s.GetProperty("tamanho").GetString()!, s => s.GetProperty("id").GetGuid());
        return [skus["P"], skus["M"]];
    }

    private static async Task<Loja> LojaAsync(HttpClient c, int saldoP = 10, int saldoM = 5)
    {
        var primeiro = await ProdutoAsync(c, Nome("REF"), saldoP, saldoM);
        var segundo = await ProdutoAsync(c, Nome("OUT"), 20, 20);
        var conta = await CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 0m });
        var dinheiro = await CriarAsync(c, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Dinheiro"), tipo = "Dinheiro", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, contaBancariaId = conta, prazoEmDiasUteis = 0, modo = "TudoJunto", taxas = Array.Empty<object>() });
        var revendedor = await CriarAsync(c, "/api/fichas/revendedores", new { nome = Nome("Revendedora") });
        return new Loja(primeiro[0], primeiro[1], segundo[0], conta, dinheiro, revendedor);
    }

    private static Task<Guid> OutroRevendedorAsync(HttpClient c) => CriarAsync(c, "/api/fichas/revendedores", new { nome = Nome("Revendedora") });

    private static string Hoje => RelogioDoBrasil.Instancia.GetLocalNow().DateTime.ToString("yyyy-MM-dd");

    private static object Ficha(Loja l, object[]? itens = null, decimal comissao = 10m, string? prazo = null) => new
    {
        revendedorId = l.Revendedor,
        dataDeEnvio = Hoje,
        prazoDeAcerto = prazo,
        comissaoPercentual = comissao,
        itens = itens ?? [new { skuId = l.SkuP, quantidade = 6 }, new { skuId = l.SkuM, quantidade = 4 }],
        observacao = (string?)null,
    };

    private static async Task<JsonElement> EnviarAsync(HttpClient c, object ficha)
    {
        var r = await c.PostAsJsonAsync(U("/api/fichas"), ficha);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    private static Guid ItemDe(JsonElement ficha, string tamanho) =>
        ficha.GetProperty("itens").EnumerateArray().Single(i => i.GetProperty("tamanho").GetString() == tamanho).GetProperty("id").GetGuid();

    private static object Pedido(Guid item, int vendida, int devolvida) => new { itemDeFichaId = item, vendida, devolvida };

    private static object Acerto(object[] itens, object[]? pagamentos = null, string? vencimento = null, object? novaFicha = null) => new
    {
        data = Hoje,
        itens,
        pagamentos = pagamentos ?? [],
        vencimentoDoRestante = vencimento,
        novaFicha,
        observacao = (string?)null,
    };

    private static async Task<int> SaldoAsync(HttpClient c, Guid sku)
    {
        var produtos = await CorpoAsync(await c.GetAsync(U("/api/vendas/produtos")));
        return produtos.EnumerateArray().SelectMany(p => p.GetProperty("tamanhos").EnumerateArray()).Single(t => t.GetProperty("skuId").GetGuid() == sku).GetProperty("saldo").GetInt32();
    }

    private static async Task<JsonElement> AcertarAsync(HttpClient c, Guid ficha, object acerto)
    {
        var r = await c.PostAsJsonAsync(U($"/api/fichas/{ficha}/acertos"), acerto);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    private static async Task<JsonElement> ObterAsync(HttpClient c, Guid ficha) => await CorpoAsync(await c.GetAsync(U($"/api/fichas/{ficha}")));

    [Fact]
    public async Task Remessa_tira_do_estoque_copia_o_preco_de_atacado_e_deixa_a_ficha_aberta()
    {
        var l = await LojaAsync(_ana);

        var ficha = await EnviarAsync(_ana, Ficha(l));

        Assert.Equal("FIC-000001", ficha.GetProperty("referencia").GetString());
        Assert.Equal("Aberta", ficha.GetProperty("status").GetString());
        Assert.Equal(10, ficha.GetProperty("emPoder").GetInt32());
        Assert.Equal(400m, ficha.GetProperty("valorEmPoder").GetDecimal());
        Assert.All(ficha.GetProperty("itens").EnumerateArray(), i => Assert.Equal(40m, i.GetProperty("precoUnitario").GetDecimal()));
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(1, await SaldoAsync(_ana, l.SkuM));
    }

    [Fact]
    public async Task Remessa_sem_saldo_e_recusada_e_nada_e_gravado_a_nao_ser_que_a_politica_permita()
    {
        var l = await LojaAsync(_ana, saldoP: 2);

        var recusada = await _ana.PostAsJsonAsync(U("/api/fichas"), Ficha(l));
        Assert.Equal(HttpStatusCode.Conflict, recusada.StatusCode);
        Assert.Contains("Sem saldo", await recusada.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(2, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/fichas")))).GetProperty("total").GetInt32());

        await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), new { permitirVendaSemEstoque = true, avisarVendaSemEstoque = true, destacarTamanhosSemEstoque = true, diasDeAlertaDeEncomenda = 3, mensagemDeEncomendaParcial = (string?)null, mensagemDeEncomendaConcluida = (string?)null });
        var ficha = await EnviarAsync(_ana, Ficha(l));
        Assert.Equal("FIC-000001", ficha.GetProperty("referencia").GetString());
        Assert.Equal(-4, await SaldoAsync(_ana, l.SkuP));
    }

    [Theory]
    [InlineData("semItens")]
    [InlineData("quantidadeZero")]
    [InlineData("comissaoAcimaDe100")]
    [InlineData("prazoAntesDoEnvio")]
    [InlineData("revendedorInexistente")]
    public async Task Dados_invalidos_voltam_400(string caso)
    {
        var l = await LojaAsync(_ana);
        object corpo = caso switch
        {
            "semItens" => Ficha(l, itens: []),
            "quantidadeZero" => Ficha(l, itens: [new { skuId = l.SkuP, quantidade = 0 }]),
            "comissaoAcimaDe100" => Ficha(l, comissao: 150m),
            "prazoAntesDoEnvio" => Ficha(l, prazo: RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(-5).ToString("yyyy-MM-dd")),
            _ => new { revendedorId = Guid.NewGuid(), dataDeEnvio = Hoje, prazoDeAcerto = (string?)null, comissaoPercentual = 10m, itens = new[] { new { skuId = l.SkuP, quantidade = 1 } }, observacao = (string?)null },
        };

        var resposta = await _ana.PostAsJsonAsync(U("/api/fichas"), corpo);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Acerto_parcial_gera_a_venda_de_atacado_com_a_comissao_devolve_ao_estoque_e_deixa_o_resto_a_receber()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();

        // P: vendeu 3 e devolveu 2 (sobra 1 com ela); M: nada. Comissão de 10% sobre 3 × 40 = 120 → desconto 12, venda de 108.
        var resultado = await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 3, 2)], [new { meioDePagamentoId = l.Dinheiro, valor = 50m, parcelas = 1, bandeira = (string?)null, primeiroVencimento = (string?)null }], vencimento: RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(30).ToString("yyyy-MM-dd")));

        var atualizada = resultado.GetProperty("ficha");
        Assert.Equal("Finalizada", atualizada.GetProperty("status").GetString());
        var sucessora = await ObterAsync(_ana, resultado.GetProperty("novaFichaId").GetGuid());
        Assert.Equal(("Aberta", 5), (sucessora.GetProperty("status").GetString(), sucessora.GetProperty("emPoder").GetInt32()));
        var acerto = Assert.Single(atualizada.GetProperty("acertos").EnumerateArray());
        Assert.Equal((3, 2), (acerto.GetProperty("vendidas").GetInt32(), acerto.GetProperty("devolvidas").GetInt32()));

        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{resultado.GetProperty("vendaId").GetGuid()}")));
        Assert.Equal(("Ficha", "Atacado", 108m), (venda.GetProperty("origem").GetString(), venda.GetProperty("tipoDePreco").GetString(), venda.GetProperty("total").GetDecimal()));
        Assert.Equal(12m, venda.GetProperty("itens")[0].GetProperty("desconto").GetDecimal());
        Assert.Equal("Ficha", venda.GetProperty("itens")[0].GetProperty("origem").GetString());
        Assert.NotEqual("Consumidor final", venda.GetProperty("pessoa").GetString());
        Assert.Equal([50m, 58m], venda.GetProperty("pagamentos").EnumerateArray().Select(p => p.GetProperty("valor").GetDecimal()));

        // As 6 peças saíram na remessa; a devolução voltou 2. A venda do acerto não mexe mais no estoque.
        Assert.Equal(6, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(1, await SaldoAsync(_ana, l.SkuM));
        var aReceber = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=revendedorId:{l.Revendedor}")));
        Assert.Equal(2, aReceber.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Devolver_peca_vendida_no_acerto_abate_o_resto_tira_o_vendido_da_ficha_e_volta_ao_estoque()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        var resultado = await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 3, 0)], vencimento: RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(30).ToString("yyyy-MM-dd")));
        var vendaId = resultado.GetProperty("ficha").GetProperty("acertos")[0].GetProperty("vendaId").GetGuid();
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{vendaId}")));
        var antes = await SaldoAsync(_ana, l.SkuP);

        var r = await _ana.PostAsJsonAsync(U($"/api/vendas/{vendaId}/devolucoes"), new
        {
            motivo = "Defeito",
            itens = new[] { new { itemDeVendaId = venda.GetProperty("itens")[0].GetProperty("id").GetGuid(), quantidade = 1 } },
            voltarParaEncomenda = false,
            troca = Array.Empty<object>(),
            pagamentos = Array.Empty<object>(),
        });

        Assert.True(r.StatusCode == HttpStatusCode.OK, await r.Content.ReadAsStringAsync());
        var item = (await CorpoAsync(await _ana.GetAsync(U($"/api/fichas/{id}")))).GetProperty("itens").EnumerateArray().Single(i => i.GetProperty("tamanho").GetString() == "P");
        Assert.Equal((2, 1), (item.GetProperty("vendida").GetInt32(), item.GetProperty("devolvida").GetInt32()));
        Assert.Equal(antes + 1, await SaldoAsync(_ana, l.SkuP));
        Assert.True((await CorpoAsync(r)).GetProperty("devolucoes")[0].GetProperty("valorAbatido").GetDecimal() > 0);
    }

    [Fact]
    public async Task Acerto_que_deixa_resto_sem_vencimento_e_recusado_e_nada_muda()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();

        var resposta = await _ana.PostAsJsonAsync(U($"/api/fichas/{id}/acertos"), Acerto([Pedido(ItemDe(ficha, "P"), 3, 1)]));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains("vencimentoDoRestante", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        var intacta = await ObterAsync(_ana, id);
        Assert.Equal("Aberta", intacta.GetProperty("status").GetString());
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuP));
        Assert.Empty(intacta.GetProperty("acertos").EnumerateArray());
    }

    [Fact]
    public async Task Vendida_mais_devolvida_acima_do_que_esta_com_o_revendedor_e_recusada()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));

        var resposta = await _ana.PostAsJsonAsync(U($"/api/fichas/{ficha.GetProperty("id").GetGuid()}/acertos"), Acerto([Pedido(ItemDe(ficha, "P"), 5, 2)], vencimento: Hoje));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Devolver_tudo_finaliza_a_ficha_que_nao_aceita_mais_acerto()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();

        var resultado = await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 0, 6), Pedido(ItemDe(ficha, "M"), 0, 4)]));

        Assert.Equal("Finalizada", resultado.GetProperty("ficha").GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, resultado.GetProperty("vendaId").ValueKind);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuM));
        var outro = await _ana.PostAsJsonAsync(U($"/api/fichas/{id}/acertos"), Acerto([Pedido(ItemDe(ficha, "P"), 0, 1)]));
        Assert.Equal(HttpStatusCode.Conflict, outro.StatusCode);
    }

    [Fact]
    public async Task Acerto_com_saldo_mantido_abre_nova_ficha_e_so_o_item_novo_sai_do_estoque()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();

        var resultado = await AcertarAsync(_ana, id, Acerto(
            [Pedido(ItemDe(ficha, "P"), 2, 1)],
            [new { meioDePagamentoId = l.Dinheiro, valor = 72m, parcelas = 1, bandeira = (string?)null, primeiroVencimento = (string?)null }],
            novaFicha: new { prazoDeAcerto = (string?)null, comissaoPercentual = (decimal?)null, itens = new[] { new { skuId = l.SkuOutro, quantidade = 3 } } }));

        var antiga = resultado.GetProperty("ficha");
        Assert.Equal("Finalizada", antiga.GetProperty("status").GetString());
        Assert.Equal(0, antiga.GetProperty("emPoder").GetInt32());
        var nova = await ObterAsync(_ana, resultado.GetProperty("novaFichaId").GetGuid());
        Assert.Equal("FIC-000002", nova.GetProperty("referencia").GetString());
        Assert.Equal("Aberta", nova.GetProperty("status").GetString());
        // P ficou com 3 (6 - 2 - 1) e M com 4: passam para a nova ficha; mais 3 do produto novo.
        Assert.Equal(10, nova.GetProperty("emPoder").GetInt32());
        Assert.Equal(10m, nova.GetProperty("comissaoPercentual").GetDecimal());

        // Do estoque só saíram as 3 do item novo e voltou a 1 devolvida: o saldo mantido não mexe nele.
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(1, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(17, await SaldoAsync(_ana, l.SkuOutro));
        Assert.Equal("FIC-000002", Assert.Single(antiga.GetProperty("acertos").EnumerateArray()).GetProperty("novaFichaReferencia").GetString());
    }

    [Fact]
    public async Task Revendedor_com_ficha_em_aberto_nao_recebe_outra_ate_acertar()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        object[] mais = [new { skuId = l.SkuOutro, quantidade = 1 }];

        var recusada = await _ana.PostAsJsonAsync(U("/api/fichas"), Ficha(l, itens: mais));

        Assert.Equal(HttpStatusCode.Conflict, recusada.StatusCode);
        Assert.Contains("FIC-000001", await recusada.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(20, await SaldoAsync(_ana, l.SkuOutro));

        await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 0, 6), Pedido(ItemDe(ficha, "M"), 0, 4)]));
        await EnviarAsync(_ana, Ficha(l, itens: mais));
    }

    [Fact]
    public async Task Editar_nao_leva_a_ficha_para_revendedor_que_ja_tem_outra_em_aberto()
    {
        var l = await LojaAsync(_ana);
        await EnviarAsync(_ana, Ficha(l));
        var outra = l with { Revendedor = await OutroRevendedorAsync(_ana) };
        var ficha = await EnviarAsync(_ana, Ficha(outra, itens: [new { skuId = l.SkuOutro, quantidade = 1 }]));

        var resposta = await _ana.PutAsJsonAsync(U($"/api/fichas/{ficha.GetProperty("id").GetGuid()}"), Edicao(l, ficha, [new { skuId = l.SkuOutro, quantidade = 1 }]));

        Assert.Equal(HttpStatusCode.Conflict, resposta.StatusCode);
    }

    [Fact]
    public async Task Ficar_com_parte_e_levar_mais_vende_o_resto_encerra_a_ficha_e_a_nova_pode_ser_corrigida()
    {
        var l = await LojaAsync(_ana, saldoP: 30);
        var ficha = await EnviarAsync(_ana, Ficha(l, itens: [new { skuId = l.SkuP, quantidade = 10 }], comissao: 0m));
        var id = ficha.GetProperty("id").GetGuid();

        // Levou 10, vendeu 5, devolveu 3, ficou com 2 e levou mais 10.
        var resultado = await AcertarAsync(_ana, id, Acerto(
            [Pedido(ItemDe(ficha, "P"), 5, 3)],
            vencimento: Hoje,
            novaFicha: new { prazoDeAcerto = (string?)null, comissaoPercentual = (decimal?)null, itens = new[] { new { skuId = l.SkuP, quantidade = 10 } } }));

        Assert.Equal("Finalizada", resultado.GetProperty("ficha").GetProperty("status").GetString());
        var venda = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{resultado.GetProperty("vendaId").GetGuid()}")));
        Assert.Equal(200m, venda.GetProperty("total").GetDecimal());
        var novaId = resultado.GetProperty("novaFichaId").GetGuid();
        var nova = await ObterAsync(_ana, novaId);
        Assert.Equal(12, nova.GetProperty("emPoder").GetInt32());
        Assert.Equal(13, await SaldoAsync(_ana, l.SkuP));

        // O mesmo SKU está em duas linhas (2 que ficaram e 10 novas): a correção para 11 tira uma da linha mais nova.
        var editada = await _ana.PutAsJsonAsync(U($"/api/fichas/{novaId}"), Edicao(l, nova, [new { skuId = l.SkuP, quantidade = 11 }]));

        Assert.True(editada.StatusCode == HttpStatusCode.OK, await editada.Content.ReadAsStringAsync());
        Assert.Equal([2, 9], (await CorpoAsync(editada)).GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("enviada").GetInt32()));
        Assert.Equal(14, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Cancelar_a_venda_de_ficha_ja_renovada_leva_as_pecas_para_a_ficha_ativa()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        var resultado = await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 3, 0)], vencimento: Hoje));
        var novaId = resultado.GetProperty("novaFichaId").GetGuid();

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{resultado.GetProperty("vendaId").GetGuid()}/cancelar"), new { motivo = "Acerto errado" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var antiga = await ObterAsync(_ana, id);
        Assert.Equal(("Finalizada", 0), (antiga.GetProperty("status").GetString(), antiga.GetProperty("emPoder").GetInt32()));
        // 7 que passaram no acerto + as 3 da venda cancelada.
        Assert.Equal(10, (await ObterAsync(_ana, novaId)).GetProperty("emPoder").GetInt32());
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Cancelar_a_ficha_aberta_devolve_o_estoque_e_com_acerto_e_recusado()
    {
        var l = await LojaAsync(_ana);
        var primeira = await EnviarAsync(_ana, Ficha(l));
        var idPrimeira = primeira.GetProperty("id").GetGuid();

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/fichas/{idPrimeira}/cancelar"), new { motivo = "Revendedora desistiu" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var corpo = await CorpoAsync(cancelada);
        Assert.Equal(("Cancelada", 0), (corpo.GetProperty("status").GetString(), corpo.GetProperty("emPoder").GetInt32()));
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/fichas/{idPrimeira}/cancelar"), new { motivo = "De novo" })).StatusCode);

        var segunda = await EnviarAsync(_ana, Ficha(l));
        var idSegunda = segunda.GetProperty("id").GetGuid();
        await AcertarAsync(_ana, idSegunda, Acerto([Pedido(ItemDe(segunda, "P"), 0, 1)]));
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/fichas/{idSegunda}/cancelar"), new { motivo = "Depois do acerto" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/fichas/{idSegunda}/cancelar"), new { motivo = " " })).StatusCode);
    }

    [Fact]
    public async Task Cancelar_a_venda_do_acerto_devolve_as_pecas_vendidas_a_ficha()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        var resultado = await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 6, 0), Pedido(ItemDe(ficha, "M"), 0, 4)], vencimento: RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(10).ToString("yyyy-MM-dd")));
        Assert.Equal("Finalizada", resultado.GetProperty("ficha").GetProperty("status").GetString());
        var vendaId = resultado.GetProperty("vendaId").GetGuid();

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{vendaId}/cancelar"), new { motivo = "Acerto errado" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var depois = await ObterAsync(_ana, id);
        Assert.Equal("Parcial", depois.GetProperty("status").GetString());
        Assert.Equal(6, depois.GetProperty("emPoder").GetInt32());
        Assert.True(Assert.Single(depois.GetProperty("acertos").EnumerateArray()).GetProperty("vendaCancelada").GetBoolean());
        // O que foi devolvido ao estoque no acerto continua devolvido; o vendido não volta ao estoque, volta à ficha.
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Lista_busca_pelo_numero_e_pelo_revendedor_filtra_atrasadas_e_totaliza()
    {
        var l = await LojaAsync(_ana);
        // Uma ficha ativa por revendedor: as três são de revendedores diferentes.
        var segunda = l with { Revendedor = await OutroRevendedorAsync(_ana) };
        var terceira = l with { Revendedor = await OutroRevendedorAsync(_ana) };
        var atrasada = await EnviarAsync(_ana, Ficha(l, itens: [new { skuId = l.SkuP, quantidade = 2 }]));
        await EnviarAsync(_ana, Ficha(segunda, itens: [new { skuId = l.SkuM, quantidade = 1 }], prazo: RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(20).ToString("yyyy-MM-dd")));
        // O prazo no passado só se consegue gravando o envio também no passado: a ficha de prazo vencido é a de envio antigo.
        var antiga = await _ana.PostAsJsonAsync(U("/api/fichas"), new { revendedorId = terceira.Revendedor, dataDeEnvio = RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(-30).ToString("yyyy-MM-dd"), prazoDeAcerto = RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(-10).ToString("yyyy-MM-dd"), comissaoPercentual = 0m, itens = new[] { new { skuId = l.SkuOutro, quantidade = 5 } }, observacao = (string?)null });
        Assert.Equal(HttpStatusCode.Created, antiga.StatusCode);

        var porNumero = await CorpoAsync(await _ana.GetAsync(U("/api/fichas?busca=FIC-000001")));
        var atrasadas = await CorpoAsync(await _ana.GetAsync(U("/api/fichas?filtro=situacao:atrasada")));
        var totais = await CorpoAsync(await _ana.GetAsync(U("/api/fichas/totais")));
        var porRevendedor = await CorpoAsync(await _ana.GetAsync(U("/api/fichas/em-aberto-por-revendedor")));

        Assert.Equal(atrasada.GetProperty("id").GetGuid(), Assert.Single(porNumero.GetProperty("itens").EnumerateArray()).GetProperty("id").GetGuid());
        var daLista = Assert.Single(atrasadas.GetProperty("itens").EnumerateArray());
        Assert.True(daLista.GetProperty("atrasada").GetBoolean());
        Assert.Equal((3, 1, 8), (totais.GetProperty("emAberto").GetInt32(), totais.GetProperty("atrasadas").GetInt32(), totais.GetProperty("pecasEmPoder").GetInt32()));
        Assert.Equal(3, porRevendedor.GetArrayLength());
        Assert.Equal(8, porRevendedor.EnumerateArray().Sum(r => r.GetProperty("pecasEmPoder").GetInt32()));
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_acerta_a_ficha_da_outra()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/fichas/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/fichas/{id}/acertos"), Acerto([Pedido(ItemDe(ficha, "P"), 0, 1)]))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/fichas/{id}/cancelar"), new { motivo = "Intrusa" })).StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/fichas")))).GetProperty("total").GetInt32());

        var daBia = await LojaAsync(_bia);
        var cruzada = await _bia.PostAsJsonAsync(U("/api/fichas"), new { revendedorId = daBia.Revendedor, dataDeEnvio = Hoje, prazoDeAcerto = (string?)null, comissaoPercentual = 0m, itens = new[] { new { skuId = l.SkuP, quantidade = 1 } }, observacao = (string?)null });
        Assert.Equal(HttpStatusCode.BadRequest, cruzada.StatusCode);
    }

    private static object Edicao(Loja l, JsonElement ficha, object[] itens, uint? versao = null) => new
    {
        revendedorId = l.Revendedor,
        dataDeEnvio = Hoje,
        prazoDeAcerto = (string?)null,
        comissaoPercentual = 20m,
        itens,
        observacao = "corrigida",
        versao = versao ?? ficha.GetProperty("versao").GetUInt32(),
    };

    [Fact]
    public async Task Editar_a_ficha_move_so_a_diferenca_do_estoque_e_quem_estava_atrasado_recebe_conflito()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        object[] itens = [new { skuId = l.SkuP, quantidade = 8 }, new { skuId = l.SkuOutro, quantidade = 2 }];

        var resposta = await _ana.PutAsJsonAsync(U($"/api/fichas/{id}"), Edicao(l, ficha, itens));

        Assert.True(resposta.StatusCode == HttpStatusCode.OK, await resposta.Content.ReadAsStringAsync());
        var editada = await CorpoAsync(resposta);
        Assert.Equal((10, 20m, "corrigida"), (editada.GetProperty("emPoder").GetInt32(), editada.GetProperty("comissaoPercentual").GetDecimal(), editada.GetProperty("observacao").GetString()));
        Assert.Equal(2, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(18, await SaldoAsync(_ana, l.SkuOutro));
        var atrasado = await _ana.PutAsJsonAsync(U($"/api/fichas/{id}"), Edicao(l, ficha, itens));
        Assert.Equal(HttpStatusCode.Conflict, atrasado.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PutAsJsonAsync(U($"/api/fichas/{id}"), Edicao(l, ficha, itens))).StatusCode);
    }

    [Fact]
    public async Task Ficha_com_acerto_nao_se_edita()
    {
        var l = await LojaAsync(_ana);
        var ficha = await EnviarAsync(_ana, Ficha(l));
        var id = ficha.GetProperty("id").GetGuid();
        await AcertarAsync(_ana, id, Acerto([Pedido(ItemDe(ficha, "P"), 0, 1)]));

        var resposta = await _ana.PutAsJsonAsync(U($"/api/fichas/{id}"), Edicao(l, await ObterAsync(_ana, id), [new { skuId = l.SkuP, quantidade = 1 }]));

        Assert.Equal(HttpStatusCode.Conflict, resposta.StatusCode);
    }
}
