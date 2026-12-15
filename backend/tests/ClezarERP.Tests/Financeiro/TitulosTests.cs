using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>
/// Contas a receber e a pagar: parcelamento, taxa do cartão copiada no título, baixa (total e parcial) com o lançamento no extrato,
/// cancelamento, transferência e ajuste entre contas, e o isolamento entre empresas.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class TitulosTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static string Nome(string prefixo) => $"{prefixo} {Guid.NewGuid():N}"[..20];

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<Guid> CriarAsync(HttpClient c, string url, object corpo)
    {
        var r = await c.PostAsJsonAsync(U(url), corpo);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    private static Task<Guid> ContaAsync(HttpClient c, decimal saldoInicial = 0) =>
        CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Conta"), tipo = "Caixa", saldoInicial });

    private static Task<Guid> ClienteAsync(HttpClient c) => CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });

    private static Task<Guid> CategoriaAsync(HttpClient c, string natureza) =>
        CriarAsync(c, "/api/financeiro/categorias-financeiras", new { nome = Nome("Cat"), natureza });

    private static async Task<JsonElement> ListaAsync(HttpResponseMessage r)
    {
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static object Receber(Guid cliente, decimal valor, int parcelas, string emissao, string? primeiro = null, Guid? meio = null, string? bandeira = null, Guid? categoria = null) =>
        new { clienteId = cliente, descricao = "Venda de pijamas", valor, parcelas, emissao, primeiroVencimento = primeiro, meioDePagamentoId = meio, bandeira, categoriaFinanceiraId = categoria };

    private static object Baixa(Guid conta, decimal valor, string data = "2026-11-16", decimal juros = 0, decimal multa = 0, decimal desconto = 0, decimal? taxa = null) =>
        new { data, valor, juros, multa, desconto, taxa, contaBancariaId = conta };

    private static async Task<decimal> SaldoAsync(HttpClient c, Guid conta)
    {
        var saldos = await CorpoAsync(await c.GetAsync(U("/api/financeiro/extrato/saldos")));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == conta).GetProperty("saldo").GetDecimal();
    }

    [Fact]
    public async Task Receber_parcelado_gera_um_titulo_por_parcela_com_o_mesmo_numero_e_resto_na_ultima()
    {
        var cliente = await ClienteAsync(_ana);
        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 3, "2026-11-02", "2026-12-01")));

        Assert.Equal(3, titulos.GetArrayLength());
        Assert.Equal([33.33m, 33.33m, 33.34m], titulos.EnumerateArray().Select(t => t.GetProperty("valor").GetDecimal()));
        Assert.Equal([1, 2, 3], titulos.EnumerateArray().Select(t => t.GetProperty("parcela").GetInt32()));
        Assert.All(titulos.EnumerateArray(), t => Assert.Equal(3, t.GetProperty("totalDeParcelas").GetInt32()));
        Assert.Equal("2026-12-01", titulos[0].GetProperty("vencimento").GetString());
        Assert.Equal("Aberto", titulos[0].GetProperty("status").GetString());
        var numero = titulos[0].GetProperty("numero").GetInt64();
        Assert.All(titulos.EnumerateArray(), t => Assert.Equal(numero, t.GetProperty("numero").GetInt64()));
        Assert.Equal([$"CR-{numero:D6}/1", $"CR-{numero:D6}/2", $"CR-{numero:D6}/3"], titulos.EnumerateArray().Select(t => t.GetProperty("referencia").GetString()));
    }

    [Fact]
    public async Task Receber_pede_cliente_ou_revendedor_e_so_um_dos_dois()
    {
        var nenhum = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), new { descricao = "x", valor = 10m, parcelas = 1, emissao = "2026-11-16" });
        Assert.Equal(HttpStatusCode.BadRequest, nenhum.StatusCode);

        var inexistente = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(Guid.NewGuid(), 10m, 1, "2026-11-16"));
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);
    }

    [Fact]
    public async Task Cartao_de_credito_antecipado_vira_um_titulo_so_com_a_taxa_das_parcelas_e_o_prazo_do_meio()
    {
        var conta = await ContaAsync(_ana);
        var meio = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Crédito Stone"),
            tipo = "CartaoDeCredito",
            aceitaParcelas = true,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            contaBancariaId = conta,
            prazoEmDiasUteis = 1,
            modo = "TudoJunto",
            taxas = new object[]
            {
                new { bandeira = "Qualquer", parcelas = 3, taxaPercentual = 5m },
                new { bandeira = "Visa", parcelas = 3, taxaPercentual = 4m },
            },
        });
        var cliente = await ClienteAsync(_ana);

        // Sexta-feira + 1 dia útil = segunda-feira.
        var visa = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 300m, 3, "2026-11-13", meio: meio, bandeira: "Visa")));
        var titulo = Assert.Single(visa.EnumerateArray());
        Assert.Equal("2026-11-16", titulo.GetProperty("vencimento").GetString());
        Assert.Equal(300m, titulo.GetProperty("valor").GetDecimal());
        Assert.Equal(3, titulo.GetProperty("parcelasNoCartao").GetInt32());
        Assert.Equal(4m, titulo.GetProperty("taxaPercentual").GetDecimal());
        Assert.Equal(288m, titulo.GetProperty("valorLiquidoPrevisto").GetDecimal());

        // Bandeira sem taxa própria usa a "Qualquer".
        var elo = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 300m, 3, "2026-11-13", meio: meio, bandeira: "Elo")));
        Assert.Equal(5m, elo[0].GetProperty("taxaPercentual").GetDecimal());
    }

    [Fact]
    public async Task Cartao_parcela_a_parcela_gera_um_titulo_por_mes_a_partir_do_prazo()
    {
        var meio = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Crédito Cielo"),
            tipo = "CartaoDeCredito",
            aceitaParcelas = true,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            prazoEmDiasUteis = 1,
            modo = "ParcelaAParcela",
            taxas = new object[] { new { bandeira = "Qualquer", parcelas = 2, taxaPercentual = 3m } },
        });
        var cliente = await ClienteAsync(_ana);

        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 200m, 2, "2026-11-02", meio: meio)));
        Assert.Equal(2, titulos.GetArrayLength());
        Assert.Equal("2026-11-03", titulos[0].GetProperty("vencimento").GetString());
        Assert.Equal("2026-12-03", titulos[1].GetProperty("vencimento").GetString());
        Assert.Equal(97m, titulos[0].GetProperty("valorLiquidoPrevisto").GetDecimal());
    }

    [Fact]
    public async Task Meio_que_nao_aceita_parcelas_recusa_a_venda_parcelada()
    {
        var meio = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("PIX"), tipo = "Pix", taxas = Array.Empty<object>() });
        var cliente = await ClienteAsync(_ana);
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 2, "2026-11-16", meio: meio));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task Categoria_precisa_ter_a_natureza_do_titulo()
    {
        var cliente = await ClienteAsync(_ana);
        var despesa = await CategoriaAsync(_ana, "Despesa");
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 1, "2026-11-16", categoria: despesa));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);

        var receita = await CategoriaAsync(_ana, "Receita");
        var pagar = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "Aluguel", valor = 100m, emissao = "2026-11-16", categoriaFinanceiraId = receita });
        Assert.Equal(HttpStatusCode.BadRequest, pagar.StatusCode);
    }

    [Fact]
    public async Task Pagar_com_condicao_de_pagamento_usa_as_parcelas_e_os_prazos_dela()
    {
        var categoria = await CategoriaAsync(_ana, "Despesa");
        var condicao = await CriarAsync(_ana, "/api/financeiro/condicoes-de-pagamento", new { nome = Nome("30/60/90"), numeroDeParcelas = 3, primeiroVencimentoEmDias = 30, intervaloEmDias = 30 });
        var fornecedor = await CriarAsync(_ana, "/api/financeiro/fornecedores", new { nome = Nome("Tecidos") });

        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new
        {
            fornecedorId = fornecedor,
            descricao = "Compra de malha",
            valor = 900m,
            emissao = "2026-11-02",
            condicaoDePagamentoId = condicao,
            categoriaFinanceiraId = categoria,
        }));

        Assert.Equal(["2026-12-02", "2027-01-01", "2027-02-01"], titulos.EnumerateArray().Select(t => t.GetProperty("vencimento").GetString()));
        Assert.StartsWith("CP-", titulos[0].GetProperty("referencia").GetString());
        Assert.Equal("Tecidos", titulos[0].GetProperty("fornecedor").GetString()![..7]);

        // Com condição, as parcelas não se informam à parte.
        var conflito = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "x", valor = 10m, emissao = "2026-11-02", parcelas = 2, condicaoDePagamentoId = condicao, categoriaFinanceiraId = categoria });
        Assert.Equal(HttpStatusCode.BadRequest, conflito.StatusCode);
    }

    [Fact]
    public async Task Baixa_parcial_e_total_atualizam_o_titulo_e_o_extrato_da_conta()
    {
        var conta = await ContaAsync(_ana, saldoInicial: 100m);
        var categoria = await CategoriaAsync(_ana, "Despesa");
        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "Aluguel", valor = 200m, emissao = "2026-11-16", categoriaFinanceiraId = categoria }));
        var id = titulos[0].GetProperty("id").GetGuid();

        var parcial = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"), Baixa(conta, 80m));
        Assert.Equal(HttpStatusCode.OK, parcial.StatusCode);
        var depois = await CorpoAsync(parcial);
        Assert.Equal("Parcial", depois.GetProperty("status").GetString());
        Assert.Equal(120m, depois.GetProperty("saldo").GetDecimal());
        Assert.Equal(20m, await SaldoAsync(_ana, conta));

        // Juros e multa saem da conta, mas só o valor abate o título.
        var total = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"), Baixa(conta, 120m, juros: 5m, multa: 2m, desconto: 1m));
        var quitado = await CorpoAsync(total);
        Assert.Equal("Quitado", quitado.GetProperty("status").GetString());
        Assert.Equal(0m, quitado.GetProperty("saldo").GetDecimal());
        Assert.Equal(20m - 126m, await SaldoAsync(_ana, conta));

        var baixas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas")));
        Assert.Equal([80m, 126m], baixas.EnumerateArray().Select(b => b.GetProperty("valorMovimentado").GetDecimal()));

        var extrato = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/extrato?filtro=conta:{conta}")));
        Assert.Equal(2, extrato.GetProperty("total").GetInt32());

        var de = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"), Baixa(conta, 1m));
        Assert.Equal(HttpStatusCode.Conflict, de.StatusCode);
    }

    [Fact]
    public async Task Recebimento_do_cartao_desconta_a_taxa_copiada_no_titulo()
    {
        var conta = await ContaAsync(_ana);
        var meio = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Débito Stone"),
            tipo = "CartaoDeDebito",
            prazoEmDiasUteis = 1,
            taxas = new object[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 2m } },
        });
        var cliente = await ClienteAsync(_ana);
        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 200m, 1, "2026-11-16", meio: meio)));
        var id = titulos[0].GetProperty("id").GetGuid();

        var r = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 200m));
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("Quitado", (await CorpoAsync(r)).GetProperty("status").GetString());
        Assert.Equal(196m, await SaldoAsync(_ana, conta));

        var baixas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas")));
        Assert.Equal(4m, baixas[0].GetProperty("taxa").GetDecimal());
    }

    [Fact]
    public async Task Baixa_acima_do_saldo_ou_em_conta_de_outra_empresa_e_recusada_sem_lancar_nada()
    {
        var conta = await ContaAsync(_ana);
        var contaDaBia = await ContaAsync(_bia);
        var cliente = await ClienteAsync(_ana);
        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16")));
        var id = titulos[0].GetProperty("id").GetGuid();

        var acima = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 50.01m));
        Assert.True(acima.StatusCode == HttpStatusCode.BadRequest, await acima.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(contaDaBia, 50m))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 0m))).StatusCode);
        Assert.Equal(0m, await SaldoAsync(_ana, conta));
    }

    [Fact]
    public async Task Cancela_titulo_aberto_mas_nao_o_que_ja_tem_baixa()
    {
        var conta = await ContaAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var primeiro = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();
        var segundo = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();

        var cancelado = await _ana.PostAsync(U($"/api/financeiro/contas-a-receber/{primeiro}/cancelar"), null);
        Assert.Equal(HttpStatusCode.OK, cancelado.StatusCode);
        Assert.Equal("Cancelado", (await CorpoAsync(cancelado)).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{primeiro}/baixas"), Baixa(conta, 10m))).StatusCode);

        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{segundo}/baixas"), Baixa(conta, 10m));
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsync(U($"/api/financeiro/contas-a-receber/{segundo}/cancelar"), null)).StatusCode);
    }

    [Fact]
    public async Task Estorno_devolve_o_saldo_ao_titulo_e_lanca_o_contrario_no_extrato()
    {
        var conta = await ContaAsync(_ana, saldoInicial: 100m);
        var cliente = await ClienteAsync(_ana);
        var id = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();
        var quitado = await CorpoAsync(await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 50m)));
        Assert.Equal("Quitado", quitado.GetProperty("status").GetString());
        Assert.Equal(150m, await SaldoAsync(_ana, conta));
        var baixaId = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"))))[0].GetProperty("id").GetGuid();

        var estorno = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas/{baixaId}/estornar"), new { motivo = "Lançada na conta errada", data = "2026-11-17" });
        Assert.Equal(HttpStatusCode.OK, estorno.StatusCode);
        var titulo = await CorpoAsync(estorno);
        Assert.Equal("Aberto", titulo.GetProperty("status").GetString());
        Assert.Equal(50m, titulo.GetProperty("saldo").GetDecimal());
        Assert.Equal(100m, await SaldoAsync(_ana, conta));

        // A baixa continua no histórico, marcada; e o extrato ganhou o lançamento contrário (nada foi apagado).
        var baixa = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"))))[0];
        Assert.Equal("2026-11-17", baixa.GetProperty("estornadaEm").GetString());
        Assert.Equal("Lançada na conta errada", baixa.GetProperty("motivoDoEstorno").GetString());
        var extrato = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/extrato?filtro=conta:{conta}")));
        Assert.Equal(2, extrato.GetProperty("total").GetInt32());
        Assert.Contains(extrato.GetProperty("itens").EnumerateArray(), l => l.GetProperty("tipo").GetString() == "Estorno" && l.GetProperty("valor").GetDecimal() == -50m);

        // Não se estorna duas vezes, e o título pode receber de novo.
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas/{baixaId}/estornar"), new { motivo = "Outra vez" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 50m))).StatusCode);
    }

    [Fact]
    public async Task Estorno_de_baixa_parcial_deixa_o_titulo_parcial_e_exige_o_motivo()
    {
        var conta = await ContaAsync(_ana);
        var categoria = await CategoriaAsync(_ana, "Despesa");
        var id = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "Luz", valor = 100m, emissao = "2026-11-16", categoriaFinanceiraId = categoria })))[0].GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"), Baixa(conta, 30m));
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"), Baixa(conta, 20m));
        var primeira = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas"))))[0].GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas/{primeira}/estornar"), new { motivo = "" })).StatusCode);

        var depois = await CorpoAsync(await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{id}/baixas/{primeira}/estornar"), new { motivo = "Valor errado" }));
        Assert.Equal("Parcial", depois.GetProperty("status").GetString());
        Assert.Equal(80m, depois.GetProperty("saldo").GetDecimal());
        Assert.Equal(-20m, await SaldoAsync(_ana, conta));
    }

    [Fact]
    public async Task Estorno_de_baixa_de_outra_empresa_ou_de_outro_titulo_nao_existe()
    {
        var conta = await ContaAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var a = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();
        var b = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{a}/baixas"), Baixa(conta, 10m));
        var baixaDeA = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{a}/baixas"))))[0].GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{b}/baixas/{baixaDeA}/estornar"), new { motivo = "Troca" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{a}/baixas/{baixaDeA}/estornar"), new { motivo = "Troca" })).StatusCode);
    }

    [Fact]
    public async Task Lista_filtra_por_situacao_e_por_periodo_de_vencimento()
    {
        var cliente = await ClienteAsync(_ana);
        await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 10m, 1, "2020-01-01"));
        await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 20m, 1, "2099-01-01"));

        var atrasados = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{cliente}&filtro=situacao:atrasado")));
        Assert.Equal(1, atrasados.GetProperty("total").GetInt32());
        Assert.True(atrasados.GetProperty("itens")[0].GetProperty("atrasado").GetBoolean());

        var futuros = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{cliente}&filtro=de:2090-01-01")));
        Assert.Equal(20m, futuros.GetProperty("itens")[0].GetProperty("valor").GetDecimal());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U("/api/financeiro/contas-a-receber?filtro=de:ontem"))).StatusCode);
    }

    [Fact]
    public async Task A_busca_pela_referencia_de_uma_parcela_acha_as_parcelas_daquele_numero_na_lista_e_nos_totais()
    {
        var cliente = await ClienteAsync(_ana);
        var titulos = await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 30m, 2, "2026-11-02")));
        var referencia = titulos[1].GetProperty("referencia").GetString()!;

        var lista = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?busca={referencia}")));
        Assert.Equal(2, lista.GetProperty("total").GetInt32());
        Assert.Contains(referencia, lista.GetProperty("itens").EnumerateArray().Select(t => t.GetProperty("referencia").GetString()));

        var totais = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/totais?busca={referencia}")));
        Assert.Equal(2, totais.GetProperty("quantidade").GetInt32());
    }

    [Fact]
    public async Task O_filtro_de_periodo_da_grade_aceita_as_duas_pontas_ou_so_uma()
    {
        var cliente = await ClienteAsync(_ana);
        await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 10m, 1, "2020-01-01"));
        await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 20m, 1, "2099-01-01"));
        var basico = $"/api/financeiro/contas-a-receber?filtro=clienteId:{cliente}";

        var dentro = await CorpoAsync(await _ana.GetAsync(U($"{basico}&filtro=vencimento:2019-12-01..2020-12-31")));
        Assert.Equal(1, dentro.GetProperty("total").GetInt32());
        Assert.Equal(10m, dentro.GetProperty("itens")[0].GetProperty("valor").GetDecimal());

        var soDe = await CorpoAsync(await _ana.GetAsync(U($"{basico}&filtro=vencimento:2090-01-01..")));
        Assert.Equal(20m, soDe.GetProperty("itens")[0].GetProperty("valor").GetDecimal());

        var soAte = await CorpoAsync(await _ana.GetAsync(U($"{basico}&filtro=vencimento:..2030-01-01")));
        Assert.Equal(10m, soAte.GetProperty("itens")[0].GetProperty("valor").GetDecimal());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"{basico}&filtro=vencimento:ontem..hoje"))).StatusCode);
        // O extrato usa o mesmo período, na coluna "data".
        Assert.Equal(HttpStatusCode.OK, (await _ana.GetAsync(U("/api/financeiro/extrato?filtro=data:2020-01-01..2030-01-01"))).StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_baixa_os_titulos_da_outra()
    {
        var conta = await ContaAsync(_bia);
        var cliente = await ClienteAsync(_ana);
        var id = (await ListaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 50m, 1, "2026-11-16"))))[0].GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/financeiro/contas-a-receber/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), Baixa(conta, 10m))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/financeiro/contas-a-receber/{id}/cancelar"), null)).StatusCode);
    }

    [Fact]
    public async Task Transferencia_tira_de_uma_conta_e_poe_na_outra_em_dois_lancamentos_ligados()
    {
        var origem = await ContaAsync(_ana, saldoInicial: 500m);
        var destino = await ContaAsync(_ana);

        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/extrato/transferencias"), new { contaDeOrigemId = origem, contaDeDestinoId = destino, data = "2026-11-16", valor = 120.50m });
        var lancamentos = await ListaAsync(r);
        Assert.Equal([-120.50m, 120.50m], lancamentos.EnumerateArray().Select(l => l.GetProperty("valor").GetDecimal()));
        Assert.Equal(lancamentos[0].GetProperty("transferenciaId").GetGuid(), lancamentos[1].GetProperty("transferenciaId").GetGuid());
        Assert.Equal(379.50m, await SaldoAsync(_ana, origem));
        Assert.Equal(120.50m, await SaldoAsync(_ana, destino));

        var mesma = await _ana.PostAsJsonAsync(U("/api/financeiro/extrato/transferencias"), new { contaDeOrigemId = origem, contaDeDestinoId = origem, data = "2026-11-16", valor = 1m });
        Assert.Equal(HttpStatusCode.BadRequest, mesma.StatusCode);
    }

    [Fact]
    public async Task Ajuste_corrige_o_saldo_com_motivo_obrigatorio()
    {
        var conta = await ContaAsync(_ana, saldoInicial: 100m);

        var semMotivo = await _ana.PostAsJsonAsync(U("/api/financeiro/extrato/ajustes"), new { contaBancariaId = conta, data = "2026-11-16", valor = -5m, motivo = "" });
        Assert.Equal(HttpStatusCode.BadRequest, semMotivo.StatusCode);

        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/extrato/ajustes"), new { contaBancariaId = conta, data = "2026-11-16", valor = -5.25m, motivo = "Tarifa" });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Equal(94.75m, await SaldoAsync(_ana, conta));
        Assert.Equal("Ajuste", (await CorpoAsync(r)).GetProperty("tipo").GetString());
    }

    [Fact]
    public async Task Saldo_de_uma_empresa_nao_mostra_as_contas_da_outra()
    {
        var conta = await ContaAsync(_ana);
        var saldosDaBia = await CorpoAsync(await _bia.GetAsync(U("/api/financeiro/extrato/saldos")));
        Assert.DoesNotContain(saldosDaBia.EnumerateArray(), s => s.GetProperty("contaBancariaId").GetGuid() == conta);
    }
}
