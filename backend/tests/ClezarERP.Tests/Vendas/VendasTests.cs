using Microsoft.EntityFrameworkCore;
using ClezarERP.Infra.Services.Comum;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Vendas;

/// <summary>Registro e cancelamento de vendas: total, estoque, recebimento na hora, cartão, política de saldo e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class VendasTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<Loja> LojaAsync(HttpClient c, int saldoP = 10, int saldoM = 5, bool precoPorTamanho = false)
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
            // Com o preço por tamanho, só o P tem preço próprio no varejo (60); o M e o atacado ficam em branco e usam o do produto.
            precoPorTamanho,
            precosDosTamanhos = precoPorTamanho ? new[] { new { tamanho = "P", precoVarejo = (decimal?)60m, precoAtacado = (decimal?)null } } : null,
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

    [Fact]
    public async Task Venda_a_dinheiro_calcula_o_total_tira_do_estoque_e_recebe_na_conta()
    {
        var l = await LojaAsync(_ana);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2), Item(l.SkuM, 1, preco: 45m, desconto: 5m)], [Pago(l.Dinheiro, 130m)], l.Cliente, desconto: 10m));

        Assert.Equal("VEN-000001", venda.GetProperty("referencia").GetString());
        Assert.Equal(140m, venda.GetProperty("subtotal").GetDecimal());
        Assert.Equal(130m, venda.GetProperty("total").GetDecimal());
        Assert.Equal([100m, 40m], venda.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("total").GetDecimal()));
        Assert.Equal(8, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(4, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(130m, await SaldoDaContaAsync(_ana, l.Conta));
        var pagamento = Assert.Single(venda.GetProperty("pagamentos").EnumerateArray());
        Assert.Equal("Quitado", pagamento.GetProperty("status").GetString());
        Assert.Equal(0m, venda.GetProperty("recebimento").GetProperty("taxa").GetDecimal());
    }

    [Fact]
    public async Task Preco_por_tamanho_vale_na_venda_e_na_busca_e_o_tamanho_em_branco_usa_o_do_produto()
    {
        var l = await LojaAsync(_ana, precoPorTamanho: true);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1), Item(l.SkuM, 1)], [Pago(l.Dinheiro, 110m)]));
        var itens = venda.GetProperty("itens").EnumerateArray().ToDictionary(i => i.GetProperty("skuId").GetGuid(), i => i.GetProperty("precoUnitario").GetDecimal());
        Assert.Equal(60m, itens[l.SkuP]);
        Assert.Equal(50m, itens[l.SkuM]);

        var atacado = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 40m)], tipoDePreco: "Atacado"));
        Assert.Equal(40m, atacado.GetProperty("itens")[0].GetProperty("precoUnitario").GetDecimal());

        var busca = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/produtos")));
        var tamanhos = busca.EnumerateArray().SelectMany(p => p.GetProperty("tamanhos").EnumerateArray()).ToDictionary(x => x.GetProperty("skuId").GetGuid());
        Assert.Equal(60m, tamanhos[l.SkuP].GetProperty("precoVarejo").GetDecimal());
        Assert.Equal(50m, tamanhos[l.SkuM].GetProperty("precoVarejo").GetDecimal());
    }

    [Fact]
    public async Task Produtos_para_venda_filtram_pela_colecao()
    {
        await LojaAsync(_ana);

        var todos = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/produtos")));
        Assert.NotEmpty(todos.EnumerateArray());
        Assert.Equal(JsonValueKind.Null, todos[0].GetProperty("colecaoId").ValueKind);

        var deOutraColecao = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/produtos?colecaoId={Guid.NewGuid()}")));
        Assert.Empty(deOutraColecao.EnumerateArray());
    }

    [Fact]
    public async Task Preco_de_atacado_vem_do_produto_quando_o_item_nao_traz_preco()
    {
        var l = await LojaAsync(_ana);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 3)], [Pago(l.Dinheiro, 120m)], tipoDePreco: "Atacado"));

        Assert.Equal(40m, venda.GetProperty("itens")[0].GetProperty("precoUnitario").GetDecimal());
        Assert.Equal("Consumidor final", venda.GetProperty("pessoa").GetString());
    }

    [Fact]
    public async Task Venda_no_cartao_fica_a_receber_com_taxa_e_liquido_previsto()
    {
        var l = await LojaAsync(_ana);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Credito, 100m, parcelas: 2)], l.Cliente));

        var pagamento = Assert.Single(venda.GetProperty("pagamentos").EnumerateArray());
        Assert.Equal("Aberto", pagamento.GetProperty("status").GetString());
        Assert.Equal(5m, pagamento.GetProperty("taxaPercentual").GetDecimal());
        var recebimento = venda.GetProperty("recebimento");
        Assert.Equal((100m, 5m, 95m), (recebimento.GetProperty("bruto").GetDecimal(), recebimento.GetProperty("taxa").GetDecimal(), recebimento.GetProperty("liquido").GetDecimal()));
        Assert.Equal(JsonValueKind.String, recebimento.GetProperty("previsaoDeRecebimento").ValueKind);
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Pagamentos_multiplos_somam_o_total()
    {
        var l = await LojaAsync(_ana);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 40m), Pago(l.Credito, 60m)]));

        Assert.Equal(2, venda.GetProperty("pagamentos").GetArrayLength());
        Assert.Equal(40m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Pagamento_que_nao_fecha_com_o_total_e_recusado_e_nada_e_gravado()
    {
        var l = await LojaAsync(_ana);

        var resposta = await _ana.PostAsJsonAsync(U("/api/vendas"), Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 90m)]));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains("pagamentos", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/vendas")))).GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Sem_saldo_a_venda_e_recusada_com_409_e_o_estoque_nao_muda()
    {
        var l = await LojaAsync(_ana, saldoP: 1);

        var resposta = await _ana.PostAsJsonAsync(U("/api/vendas"), Venda(l, [Item(l.SkuM, 1), Item(l.SkuP, 3)], [Pago(l.Dinheiro, 200m)]));

        Assert.Equal(HttpStatusCode.Conflict, resposta.StatusCode);
        Assert.Contains($"Sem saldo: {l.Referencia} P (há 1, pediu 3)", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(5, await SaldoAsync(_ana, l.SkuM));
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Com_a_politica_da_empresa_vende_sem_saldo_e_o_saldo_fica_negativo()
    {
        var l = await LojaAsync(_ana, saldoP: 1);
        await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), new { permitirVendaSemEstoque = true, avisarVendaSemEstoque = true, destacarTamanhosSemEstoque = true, diasDeAlertaDeEncomenda = 3, mensagemDeEncomendaParcial = (string?)null, mensagemDeEncomendaConcluida = (string?)null });

        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 3)], [Pago(l.Dinheiro, 150m)]));

        Assert.Equal(-2, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Meio_recusado_pelo_financeiro_desfaz_tudo_e_o_numero_nao_pula()
    {
        var l = await LojaAsync(_ana);

        // Crédito aceita parcelas, mas dinheiro não: o financeiro recusa depois de o estoque já ter sido movimentado.
        var recusada = await _ana.PostAsJsonAsync(U("/api/vendas"), Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 100m, parcelas: 3)]));

        Assert.Equal(HttpStatusCode.BadRequest, recusada.StatusCode);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        var valida = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 100m)]));
        Assert.Equal("VEN-000001", valida.GetProperty("referencia").GetString());
    }

    [Fact]
    public async Task Meio_que_recebe_na_hora_sem_conta_e_recusado()
    {
        var l = await LojaAsync(_ana);
        var semConta = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("PIX"), tipo = "Pix", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, contaBancariaId = (Guid?)null, prazoEmDiasUteis = 0, modo = "TudoJunto", taxas = Array.Empty<object>() });

        var resposta = await _ana.PostAsJsonAsync(U("/api/vendas"), Venda(l, [Item(l.SkuP, 1)], [Pago(semConta, 50m)]));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains("conta", await resposta.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Meio_em_que_o_cliente_paga_a_taxa_repassa_o_acrescimo_e_a_empresa_recebe_o_valor_da_venda()
    {
        var l = await LojaAsync(_ana);
        var cobraDoCliente = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Crédito2"), tipo = "CartaoDeCredito", aceitaParcelas = true, quemPagaATaxa = "Cliente", aguardaConciliacao = true, contaBancariaId = l.Conta, prazoEmDiasUteis = 1, modo = "TudoJunto", taxas = new[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 3m } } });

        // 2 peças de R$ 50 = R$ 100. Com 3% de taxa, o cliente passa R$ 103,09 e a empresa recebe os R$ 100,00 da venda.
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(cobraDoCliente, 100m)]));

        Assert.Equal(100m, venda.GetProperty("total").GetDecimal());
        var recebimento = venda.GetProperty("recebimento");
        Assert.Equal((103.09m, 3.09m, 100.00m, 3.09m), (recebimento.GetProperty("bruto").GetDecimal(), recebimento.GetProperty("taxa").GetDecimal(), recebimento.GetProperty("liquido").GetDecimal(), recebimento.GetProperty("acrescimoDaTaxa").GetDecimal()));
        Assert.Equal(103.09m, venda.GetProperty("pagamentos")[0].GetProperty("valor").GetDecimal());
    }

    [Fact]
    public async Task Meio_em_que_a_empresa_paga_a_taxa_nao_tem_acrescimo()
    {
        var l = await LojaAsync(_ana);

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Credito, 100m)]));

        var recebimento = venda.GetProperty("recebimento");
        Assert.Equal((100m, 3m, 0m), (recebimento.GetProperty("bruto").GetDecimal(), recebimento.GetProperty("taxa").GetDecimal(), recebimento.GetProperty("acrescimoDaTaxa").GetDecimal()));
    }

    [Fact]
    public async Task Cancelar_a_venda_com_taxa_repassada_cancela_o_titulo_inteiro()
    {
        var l = await LojaAsync(_ana);
        var cobraDoCliente = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Crédito3"), tipo = "CartaoDeCredito", aceitaParcelas = true, quemPagaATaxa = "Cliente", aguardaConciliacao = true, contaBancariaId = l.Conta, prazoEmDiasUteis = 1, modo = "TudoJunto", taxas = new[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 3m } } });
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(cobraDoCliente, 100m)]));

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{venda.GetProperty("id").GetGuid()}/cancelar"), new { motivo = "Desistência do cliente", data = (string?)null });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal("Cancelado", (await CorpoAsync(cancelada)).GetProperty("pagamentos")[0].GetProperty("status").GetString());
    }

    [Fact]
    public async Task Troco_fica_registrado_na_venda_e_so_vale_com_dinheiro()
    {
        var l = await LojaAsync(_ana);
        object ComTroco(decimal troco) => new { meioDePagamentoId = l.Dinheiro, valor = 50m, parcelas = 1, bandeira = (string?)null, primeiroVencimento = (string?)null, troco };

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [ComTroco(50m)], l.Cliente));

        Assert.Equal((50m, 50m), (venda.GetProperty("total").GetDecimal(), venda.GetProperty("troco").GetDecimal()));
        Assert.Equal(50m, await SaldoDaContaAsync(_ana, l.Conta));
        var titulo = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{l.Cliente}")))).GetProperty("itens")[0];
        Assert.Equal((50m, 50m, 50m), (titulo.GetProperty("valor").GetDecimal(), titulo.GetProperty("valorBaixado").GetDecimal(), titulo.GetProperty("troco").GetDecimal()));
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/vendas"), Venda(l, [Item(l.SkuP, 1)], [ComTroco(-1m)]))).StatusCode);

        // A baixa lançada no contas a receber também guarda o troco: título de 200, entregou 250, voltaram 50.
        var criado = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), new { clienteId = l.Cliente, descricao = "Avulso", valor = 200m, parcelas = 1, emissao = Hoje });
        var id = (await CorpoAsync(criado))[0].GetProperty("id").GetGuid();
        var baixa = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), new { data = Hoje, valor = 200m, juros = 0m, multa = 0m, desconto = 0m, contaBancariaId = l.Conta, meioDePagamentoId = l.Dinheiro, troco = 50m });
        Assert.True(baixa.IsSuccessStatusCode, await baixa.Content.ReadAsStringAsync());
        Assert.Equal(50m, (await CorpoAsync(baixa)).GetProperty("troco").GetDecimal());
        Assert.Equal(250m, await SaldoDaContaAsync(_ana, l.Conta));
    }

    [Fact]
    public async Task Venda_no_credito_em_2x_com_operadora_mostra_um_pagamento_e_cancelar_cancela_tambem_as_parcelas_substituidas()
    {
        var l = await LojaAsync(_ana);
        var operadora = await CriarAsync(_ana, "/api/financeiro/operadoras", new { nome = Nome("Stone") });
        var stone = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Crédito Stone"), tipo = "CartaoDeCredito", aceitaParcelas = true, quemPagaATaxa = "Empresa", aguardaConciliacao = true, contaBancariaId = l.Conta, prazoEmDiasUteis = 1, modo = "TudoJunto", operadoraId = operadora, taxas = new[] { new { bandeira = "Qualquer", parcelas = 2, taxaPercentual = 4m } } });

        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(stone, 100m, parcelas: 2)], l.Cliente));

        // A venda mostra o que vai cair (o título da operadora); as duas parcelas do cliente ficam no financeiro, substituídas.
        var pagamento = Assert.Single(venda.GetProperty("pagamentos").EnumerateArray());
        Assert.Equal("Aberto", pagamento.GetProperty("status").GetString());
        Assert.Equal(96m, pagamento.GetProperty("valorLiquido").GetDecimal());
        Assert.StartsWith("Stone", pagamento.GetProperty("pagador").GetString(), StringComparison.Ordinal);
        // No banco o pagador fica gravado em todo título, também quando é o próprio cliente (as parcelas substituídas).
        await using (var contexto = postgres.CriarContexto())
        {
            var gravados = await contexto.ContasAReceber.IgnoreQueryFilters().Where(t => t.ClienteId == l.Cliente).ToListAsync();
            Assert.Equal(3, gravados.Count);
            Assert.All(gravados, t => Assert.StartsWith(t.OperadoraId is null ? "Cliente" : "Stone", t.PagadorNome, StringComparison.Ordinal));
            Assert.All(gravados, t => Assert.Equal(t.OperadoraId ?? t.ClienteId, t.PagadorId));
        }

        Assert.StartsWith("Cliente", venda.GetProperty("pessoa").GetString(), StringComparison.Ordinal);
        var substituidas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{l.Cliente}&filtro=status:Substituido")));
        Assert.Equal(2, substituidas.GetProperty("total").GetInt32());

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{venda.GetProperty("id").GetGuid()}/cancelar"), new { motivo = "Desistência do cliente", data = (string?)null });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        Assert.Equal("Cancelado", (await CorpoAsync(cancelada)).GetProperty("pagamentos")[0].GetProperty("status").GetString());
        var canceladas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{l.Cliente}&filtro=status:Cancelado")));
        // As duas parcelas do cliente e o título da operadora, que também guarda de quem foi a compra.
        Assert.Equal(3, canceladas.GetProperty("total").GetInt32());
    }

    [Theory]
    [InlineData("semItens")]
    [InlineData("quantidadeZero")]
    [InlineData("descontoMaiorQueOItem")]
    [InlineData("descontoMaiorQueAVenda")]
    [InlineData("origemDeFicha")]
    [InlineData("dataNoFuturo")]
    public async Task Dados_invalidos_voltam_400(string caso)
    {
        var l = await LojaAsync(_ana);
        var pagamentos = new[] { Pago(l.Dinheiro, 50m) };
        object venda = caso switch
        {
            "semItens" => Venda(l, [], pagamentos),
            "quantidadeZero" => Venda(l, [Item(l.SkuP, 0)], pagamentos),
            "descontoMaiorQueOItem" => Venda(l, [Item(l.SkuP, 1, desconto: 60m)], pagamentos),
            "descontoMaiorQueAVenda" => Venda(l, [Item(l.SkuP, 1)], pagamentos, desconto: 60m),
            "origemDeFicha" => new { clienteId = (Guid?)null, data = Hoje, origem = "Ficha", tipoDePreco = "Varejo", itens = new[] { Item(l.SkuP, 1) }, desconto = 0m, pagamentos, observacao = (string?)null },
            _ => new { clienteId = (Guid?)null, data = RelogioDoBrasil.Instancia.GetLocalNow().DateTime.AddDays(3).ToString("yyyy-MM-dd"), origem = "Balcao", tipoDePreco = "Varejo", itens = new[] { Item(l.SkuP, 1) }, desconto = 0m, pagamentos, observacao = (string?)null },
        };

        var resposta = await _ana.PostAsJsonAsync(U("/api/vendas"), venda);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Cancelar_devolve_o_estoque_estorna_o_recebido_e_cancela_o_a_receber()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 40m), Pago(l.Credito, 60m)]));
        var id = venda.GetProperty("id").GetGuid();

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = "Cliente desistiu" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var corpo = await CorpoAsync(cancelada);
        Assert.Equal(("Cancelada", "Cliente desistiu"), (corpo.GetProperty("status").GetString(), corpo.GetProperty("motivoDoCancelamento").GetString()));
        Assert.All(corpo.GetProperty("pagamentos").EnumerateArray(), p => Assert.Equal("Cancelado", p.GetProperty("status").GetString()));
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal(0m, await SaldoDaContaAsync(_ana, l.Conta));

        var denovo = await _ana.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = "De novo" });
        Assert.Equal(HttpStatusCode.Conflict, denovo.StatusCode);
    }

    [Fact]
    public async Task Cancelar_exige_motivo()
    {
        var l = await LojaAsync(_ana);
        var id = (await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)]))).GetProperty("id").GetGuid();

        var resposta = await _ana.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = " " });

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [Fact]
    public async Task Recebimento_lancado_depois_impede_o_cancelamento_ate_estornar()
    {
        var l = await LojaAsync(_ana);
        var venda = await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Credito, 100m)]));
        var id = venda.GetProperty("id").GetGuid();
        var titulo = venda.GetProperty("pagamentos")[0].GetProperty("tituloId").GetGuid();
        var baixa = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas"), new { data = Hoje, valor = 100m, juros = 0m, multa = 0m, desconto = 0m, taxa = (decimal?)null, contaBancariaId = l.Conta });
        Assert.Equal(HttpStatusCode.OK, baixa.StatusCode);

        var recusada = await _ana.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = "Erro de digitação" });

        Assert.Equal(HttpStatusCode.Conflict, recusada.StatusCode);
        Assert.Equal(8, await SaldoAsync(_ana, l.SkuP));
        Assert.Equal("Gerada", (await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{id}")))).GetProperty("status").GetString());

        var baixaId = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas"))))[0].GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas/{baixaId}/estornar"), new { motivo = "Baixa errada" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = "Erro de digitação" })).StatusCode);
        Assert.Equal(10, await SaldoAsync(_ana, l.SkuP));
    }

    [Fact]
    public async Task Lista_busca_pelo_numero_e_pelo_cliente_e_filtra()
    {
        var l = await LojaAsync(_ana);
        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)], l.Cliente));
        var segunda = (await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 100m)]))).GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/vendas/{segunda}/cancelar"), new { motivo = "Duplicada" });

        var porNumero = await CorpoAsync(await _ana.GetAsync(U("/api/vendas?busca=VEN-000002")));
        var porCliente = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas?filtro=clienteId:{l.Cliente}")));
        var canceladas = await CorpoAsync(await _ana.GetAsync(U("/api/vendas?filtro=status:Cancelada")));
        var totais = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/totais")));

        var todas = await CorpoAsync(await _ana.GetAsync(U("/api/vendas")));
        Assert.Equal(["VEN-000002", "VEN-000001"], todas.GetProperty("itens").EnumerateArray().Select(v => v.GetProperty("referencia").GetString()));
        var rastreio = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/{segunda}/titulos")));
        Assert.Equal("Cancelado", Assert.Single(rastreio.EnumerateArray()).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/vendas/{segunda}/titulos"))).StatusCode);

        var daVenda = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=vendaId:{segunda}")));
        Assert.Equal("Cancelado", Assert.Single(daVenda.GetProperty("itens").EnumerateArray()).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U("/api/financeiro/contas-a-receber?filtro=vendaId:abc"))).StatusCode);
        Assert.Equal("VEN-000002", Assert.Single(porNumero.GetProperty("itens").EnumerateArray()).GetProperty("referencia").GetString());
        Assert.Equal(1, porCliente.GetProperty("total").GetInt32());
        Assert.Equal(1, canceladas.GetProperty("total").GetInt32());
        Assert.Equal((50m, 1, 1, 100m, 1), (totais.GetProperty("vendido").GetDecimal(), totais.GetProperty("vendas").GetInt32(), totais.GetProperty("pecas").GetInt32(), totais.GetProperty("cancelado").GetDecimal(), totais.GetProperty("canceladas").GetInt32()));
    }

    [Fact]
    public async Task Produtos_para_venda_trazem_precos_e_saldo_por_tamanho_e_so_os_da_empresa()
    {
        var l = await LojaAsync(_ana, saldoP: 7, saldoM: 3);
        await LojaAsync(_bia);

        var produtos = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/produtos?busca={l.Referencia}")));

        var produto = Assert.Single(produtos.EnumerateArray());
        Assert.Equal((50m, 40m), (produto.GetProperty("precoVarejo").GetDecimal(), produto.GetProperty("precoAtacado").GetDecimal()));
        Assert.Equal([("P", 7), ("M", 3)], produto.GetProperty("tamanhos").EnumerateArray().Select(t => (t.GetProperty("tamanho").GetString()!, t.GetProperty("saldo").GetInt32())));
    }

    [Fact]
    public async Task Consultas_somam_so_as_vendas_geradas()
    {
        var l = await LojaAsync(_ana);
        await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 2)], [Pago(l.Dinheiro, 100m)], l.Cliente));
        var cancelada = (await RegistrarAsync(_ana, Venda(l, [Item(l.SkuM, 1)], [Pago(l.Dinheiro, 50m)], l.Cliente))).GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/vendas/{cancelada}/cancelar"), new { motivo = "Duplicada" });

        var porProduto = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/por-produto?de={Hoje}&ate={Hoje}")));
        var resumo = await CorpoAsync(await _ana.GetAsync(U($"/api/vendas/pessoa/{l.Cliente}/resumo")));
        var periodoInvalido = await _ana.GetAsync(U("/api/vendas/por-produto?de=2026-11-30&ate=2026-11-01"));

        Assert.Equal((2, 100m), (porProduto.GetProperty("pecas").GetInt32(), porProduto.GetProperty("total").GetDecimal()));
        Assert.Equal(l.Referencia, Assert.Single(porProduto.GetProperty("produtos").EnumerateArray()).GetProperty("referencia").GetString());
        Assert.Equal((1, 100m), (resumo.GetProperty("vendas").GetInt32(), resumo.GetProperty("totalComprado").GetDecimal()));
        Assert.Equal(HttpStatusCode.BadRequest, periodoInvalido.StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_cancela_a_venda_da_outra()
    {
        var l = await LojaAsync(_ana);
        var id = (await RegistrarAsync(_ana, Venda(l, [Item(l.SkuP, 1)], [Pago(l.Dinheiro, 50m)]))).GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/vendas/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/vendas/{id}/cancelar"), new { motivo = "Intrusa" })).StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/vendas")))).GetProperty("total").GetInt32());

        // A Bia também não vende o produto da Ana.
        var daBia = await LojaAsync(_bia);
        var cruzada = await _bia.PostAsJsonAsync(U("/api/vendas"), Venda(daBia, [Item(l.SkuP, 1)], [Pago(daBia.Dinheiro, 50m)]));
        Assert.Equal(HttpStatusCode.BadRequest, cruzada.StatusCode);
    }
}
