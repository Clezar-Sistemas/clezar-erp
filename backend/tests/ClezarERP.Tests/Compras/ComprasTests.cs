using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Compras;

/// <summary>Registro de compras: total, parcelas geradas, atomicidade com o financeiro, cancelamento e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ComprasTests(PostgresFixture postgres) : IAsyncLifetime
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

    private sealed record Referencias(Guid Fornecedor, Guid Condicao, Guid Categoria);

    private static async Task<Referencias> ReferenciasAsync(HttpClient c) => new(
        await CriarAsync(c, "/api/compras/fornecedores", new { nome = Nome("Tecidos") }),
        await CriarAsync(c, "/api/compras/condicoes-de-pagamento", new { nome = Nome("30/60/90"), numeroDeParcelas = 3, primeiroVencimentoEmDias = 30, intervaloEmDias = 30 }),
        await CriarAsync(c, "/api/financeiro/categorias-financeiras", new { nome = Nome("Insumos"), natureza = "Despesa" }));

    /// <summary>125 + 10 de itens, menos 15 de desconto, mais 10 de frete: R$ 130,00.</summary>
    private static object Compra(Referencias r, string data = "2026-11-16", decimal desconto = 15m, decimal frete = 10m, object[]? itens = null, Guid? categoria = null, object? pagarAgora = null) => new
    {
        pagarAgora,
        fornecedorId = r.Fornecedor,
        data,
        documentoDoFornecedor = "NF 123",
        itens = itens ?? [new { descricao = "Malha", unidade = "kg", quantidade = 10m, valorUnitario = 12.5m }, new { descricao = "Elástico", unidade = "m", quantidade = 2.5m, valorUnitario = 4m }],
        desconto,
        frete,
        condicaoDePagamentoId = r.Condicao,
        categoriaFinanceiraId = categoria ?? r.Categoria,
    };

    private static async Task<JsonElement> RegistrarAsync(HttpClient c, object compra)
    {
        var r = await c.PostAsJsonAsync(U("/api/compras"), compra);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return await CorpoAsync(r);
    }

    private static async Task<Guid> ContaAsync(HttpClient c) =>
        await CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 1000m });

    [Fact]
    public async Task Registrar_calcula_o_total_e_gera_as_parcelas_com_a_origem()
    {
        var r = await ReferenciasAsync(_ana);

        var compra = await RegistrarAsync(_ana, Compra(r));

        Assert.Equal("CMP-000001", compra.GetProperty("referencia").GetString());
        Assert.Equal(135m, compra.GetProperty("subtotal").GetDecimal());
        Assert.Equal(130m, compra.GetProperty("total").GetDecimal());
        Assert.Equal("Registrada", compra.GetProperty("status").GetString());
        Assert.Equal(["Malha", "Elástico"], compra.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("descricao").GetString()));
        Assert.Equal([125m, 10m], compra.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("total").GetDecimal()));

        var parcelas = compra.GetProperty("parcelas").EnumerateArray().ToList();
        Assert.Equal(3, parcelas.Count);
        Assert.Equal([43.33m, 43.33m, 43.34m], parcelas.Select(p => p.GetProperty("valor").GetDecimal()));
        Assert.Equal(130m, parcelas.Sum(p => p.GetProperty("valor").GetDecimal()));

        var titulo = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-pagar/{parcelas[0].GetProperty("id").GetGuid()}")));
        Assert.Equal("Compra", titulo.GetProperty("origemTipo").GetString());
        Assert.Equal(compra.GetProperty("id").GetGuid(), titulo.GetProperty("origemId").GetGuid());
        Assert.Equal(r.Fornecedor, titulo.GetProperty("fornecedorId").GetGuid());
        Assert.Equal(r.Categoria, titulo.GetProperty("categoriaFinanceiraId").GetGuid());
    }

    [Fact]
    public async Task A_numeracao_segue_a_ordem_das_compras()
    {
        var r = await ReferenciasAsync(_ana);

        await RegistrarAsync(_ana, Compra(r));
        var segunda = await RegistrarAsync(_ana, Compra(r));

        Assert.Equal("CMP-000002", segunda.GetProperty("referencia").GetString());
    }

    [Theory]
    [InlineData("semItens")]
    [InlineData("quantidadeZero")]
    [InlineData("descricaoVazia")]
    [InlineData("descontoMaiorQueOsItens")]
    [InlineData("descontoNegativo")]
    [InlineData("totalZero")]
    public async Task Dados_invalidos_voltam_400_e_nada_e_gravado(string caso)
    {
        var r = await ReferenciasAsync(_ana);
        var item = new { descricao = "Malha", unidade = "kg", quantidade = 1m, valorUnitario = 10m };
        var corpo = caso switch
        {
            "semItens" => Compra(r, itens: []),
            "quantidadeZero" => Compra(r, itens: [new { descricao = "Malha", unidade = "kg", quantidade = 0m, valorUnitario = 10m }]),
            "descricaoVazia" => Compra(r, itens: [new { descricao = " ", unidade = "kg", quantidade = 1m, valorUnitario = 10m }]),
            "descontoMaiorQueOsItens" => Compra(r, desconto: 11m, frete: 0m, itens: [item]),
            "descontoNegativo" => Compra(r, desconto: -1m, frete: 0m, itens: [item]),
            _ => Compra(r, desconto: 10m, frete: 0m, itens: [item]),
        };

        var resposta = await _ana.PostAsJsonAsync(U("/api/compras"), corpo);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/compras")))).GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Se_o_financeiro_recusa_nada_e_gravado_e_o_numero_nao_pula()
    {
        var r = await ReferenciasAsync(_ana);
        var categoriaDeReceita = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Vendas"), natureza = "Receita" });

        var recusada = await _ana.PostAsJsonAsync(U("/api/compras"), Compra(r, categoria: categoriaDeReceita));

        Assert.Equal(HttpStatusCode.BadRequest, recusada.StatusCode);
        Assert.Contains("categoriaFinanceiraId", await recusada.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/compras")))).GetProperty("total").GetInt32());
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar")))).GetProperty("total").GetInt32());

        var valida = await RegistrarAsync(_ana, Compra(r));
        Assert.Equal("CMP-000001", valida.GetProperty("referencia").GetString());
    }

    [Fact]
    public async Task Fornecedor_ou_condicao_que_nao_existem_voltam_400()
    {
        var r = await ReferenciasAsync(_ana);

        var semFornecedor = await _ana.PostAsJsonAsync(U("/api/compras"), Compra(r with { Fornecedor = Guid.NewGuid() }));
        var semCondicao = await _ana.PostAsJsonAsync(U("/api/compras"), Compra(r with { Condicao = Guid.NewGuid() }));

        Assert.Equal(HttpStatusCode.BadRequest, semFornecedor.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, semCondicao.StatusCode);
    }

    [Fact]
    public async Task Cancelar_cancela_a_compra_e_as_parcelas()
    {
        var r = await ReferenciasAsync(_ana);
        var compra = await RegistrarAsync(_ana, Compra(r));
        var id = compra.GetProperty("id").GetGuid();

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = "Pedido duplicado" });

        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
        var corpo = await CorpoAsync(cancelada);
        Assert.Equal("Cancelada", corpo.GetProperty("status").GetString());
        Assert.Equal("Pedido duplicado", corpo.GetProperty("motivoDoCancelamento").GetString());
        Assert.All(corpo.GetProperty("parcelas").EnumerateArray(), p => Assert.Equal("Cancelado", p.GetProperty("status").GetString()));

        var denovo = await _ana.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = "De novo" });
        Assert.Equal(HttpStatusCode.Conflict, denovo.StatusCode);
    }

    [Fact]
    public async Task Cancelar_exige_motivo()
    {
        var r = await ReferenciasAsync(_ana);
        var id = (await RegistrarAsync(_ana, Compra(r))).GetProperty("id").GetGuid();

        var resposta = await _ana.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = " " });

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [Fact]
    public async Task Compra_com_parcela_baixada_nao_cancela_ate_estornar()
    {
        var r = await ReferenciasAsync(_ana);
        var conta = await ContaAsync(_ana);
        var compra = await RegistrarAsync(_ana, Compra(r));
        var id = compra.GetProperty("id").GetGuid();
        var primeira = compra.GetProperty("parcelas")[0].GetProperty("id").GetGuid();

        var baixa = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{primeira}/baixas"), new { data = "2026-11-16", valor = 43.33m, juros = 0m, multa = 0m, desconto = 0m, contaBancariaId = conta });
        Assert.Equal(HttpStatusCode.OK, baixa.StatusCode);

        var recusada = await _ana.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = "Erro de digitação" });
        Assert.Equal(HttpStatusCode.Conflict, recusada.StatusCode);

        // Nada mudou: a compra segue registrada e nenhuma parcela foi cancelada.
        var atual = await CorpoAsync(await _ana.GetAsync(U($"/api/compras/{id}")));
        Assert.Equal("Registrada", atual.GetProperty("status").GetString());
        Assert.DoesNotContain(atual.GetProperty("parcelas").EnumerateArray(), p => p.GetProperty("status").GetString() == "Cancelado");

        var baixaId = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-pagar/{primeira}/baixas"))))[0].GetProperty("id").GetGuid();
        var estorno = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{primeira}/baixas/{baixaId}/estornar"), new { motivo = "Baixa errada" });
        Assert.Equal(HttpStatusCode.OK, estorno.StatusCode);

        var cancelada = await _ana.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = "Erro de digitação" });
        Assert.Equal(HttpStatusCode.OK, cancelada.StatusCode);
    }

    [Fact]
    public async Task Lista_filtra_por_status_e_por_fornecedor_e_busca_pelo_documento()
    {
        var r = await ReferenciasAsync(_ana);
        var outro = await CriarAsync(_ana, "/api/compras/fornecedores", new { nome = Nome("Aviamentos") });
        var primeira = (await RegistrarAsync(_ana, Compra(r))).GetProperty("id").GetGuid();
        await RegistrarAsync(_ana, Compra(r with { Fornecedor = outro }));
        await _ana.PostAsJsonAsync(U($"/api/compras/{primeira}/cancelar"), new { motivo = "Duplicada" });

        var canceladas = await CorpoAsync(await _ana.GetAsync(U("/api/compras?filtro=status:Cancelada")));
        var doOutro = await CorpoAsync(await _ana.GetAsync(U($"/api/compras?filtro=fornecedorId:{outro}")));
        var porDocumento = await CorpoAsync(await _ana.GetAsync(U("/api/compras?busca=NF 123")));
        var porPeriodo = await CorpoAsync(await _ana.GetAsync(U("/api/compras?filtro=data:2027-01-01..")));

        Assert.Equal(1, canceladas.GetProperty("total").GetInt32());
        Assert.Equal(1, doOutro.GetProperty("total").GetInt32());
        Assert.Equal(2, porDocumento.GetProperty("total").GetInt32());
        Assert.Equal(0, porPeriodo.GetProperty("total").GetInt32());
        Assert.Equal("CMP-000002", doOutro.GetProperty("itens")[0].GetProperty("referencia").GetString());
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_cancela_a_compra_da_outra()
    {
        var r = await ReferenciasAsync(_ana);
        var id = (await RegistrarAsync(_ana, Compra(r))).GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/compras/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/compras/{id}/cancelar"), new { motivo = "Intrusa" })).StatusCode);
        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/compras")))).GetProperty("total").GetInt32());

        // A Bia também não consegue comprar de um fornecedor da Ana.
        var refsDaBia = await ReferenciasAsync(_bia);
        var cruzada = await _bia.PostAsJsonAsync(U("/api/compras"), Compra(refsDaBia with { Fornecedor = r.Fornecedor }));
        Assert.Equal(HttpStatusCode.BadRequest, cruzada.StatusCode);
    }

    private static async Task<Guid> AVistaAsync(HttpClient c) =>
        await CriarAsync(c, "/api/compras/condicoes-de-pagamento", new { nome = Nome("À vista"), numeroDeParcelas = 1, primeiroVencimentoEmDias = 0, intervaloEmDias = 0 });

    private static async Task<decimal> SaldoAsync(HttpClient c, Guid conta)
    {
        var saldos = await CorpoAsync(await c.GetAsync(U("/api/financeiro/extrato/saldos")));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == conta).GetProperty("saldo").GetDecimal();
    }

    [Fact]
    public async Task Compra_a_vista_pode_ser_paga_na_hora_e_o_extrato_acompanha()
    {
        var r = await ReferenciasAsync(_ana);
        r = r with { Condicao = await AVistaAsync(_ana) };
        var conta = await ContaAsync(_ana);

        var compra = await RegistrarAsync(_ana, Compra(r, pagarAgora: new { contaBancariaId = conta }));

        var parcela = Assert.Single(compra.GetProperty("parcelas").EnumerateArray());
        Assert.Equal("Quitado", parcela.GetProperty("status").GetString());
        Assert.Equal(0m, parcela.GetProperty("saldo").GetDecimal());
        Assert.Equal(870m, await SaldoAsync(_ana, conta));
    }

    [Fact]
    public async Task Compra_a_vista_de_fim_de_semana_tambem_pode_ser_paga_na_hora()
    {
        var r = await ReferenciasAsync(_ana);
        r = r with { Condicao = await AVistaAsync(_ana) };
        var conta = await ContaAsync(_ana);

        // 2026-11-14 é um sábado: o vencimento da parcela vai para a segunda-feira.
        var compra = await RegistrarAsync(_ana, Compra(r, data: "2026-11-14", pagarAgora: new { contaBancariaId = conta }));

        Assert.Equal("Quitado", compra.GetProperty("parcelas")[0].GetProperty("status").GetString());
    }

    [Fact]
    public async Task Pagar_na_hora_so_vale_para_compra_a_vista_e_nada_e_gravado_se_recusa()
    {
        var r = await ReferenciasAsync(_ana);
        var conta = await ContaAsync(_ana);

        var aPrazo = await _ana.PostAsJsonAsync(U("/api/compras"), Compra(r, pagarAgora: new { contaBancariaId = conta }));
        Assert.Equal(HttpStatusCode.BadRequest, aPrazo.StatusCode);

        var contaInexistente = await _ana.PostAsJsonAsync(U("/api/compras"), Compra(r with { Condicao = await AVistaAsync(_ana) }, pagarAgora: new { contaBancariaId = Guid.NewGuid() }));
        Assert.Equal(HttpStatusCode.BadRequest, contaInexistente.StatusCode);

        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/compras")))).GetProperty("total").GetInt32());
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar")))).GetProperty("total").GetInt32());
        Assert.Equal(1000m, await SaldoAsync(_ana, conta));
    }

    [Fact]
    public async Task Por_fornecedor_soma_so_as_compras_registradas_do_periodo()
    {
        var r = await ReferenciasAsync(_ana);
        var outro = await CriarAsync(_ana, "/api/compras/fornecedores", new { nome = Nome("Aviamentos") });
        await RegistrarAsync(_ana, Compra(r));
        await RegistrarAsync(_ana, Compra(r, data: "2026-11-20"));
        var cancelada = (await RegistrarAsync(_ana, Compra(r with { Fornecedor = outro }, data: "2026-11-18"))).GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/compras/{cancelada}/cancelar"), new { motivo = "Duplicada" });
        await RegistrarAsync(_ana, Compra(r with { Fornecedor = outro }, data: "2026-10-01"));

        var resposta = await _ana.GetAsync(U("/api/compras/por-fornecedor?de=2026-11-01&ate=2026-11-30"));
        Assert.True(resposta.IsSuccessStatusCode, await resposta.Content.ReadAsStringAsync());
        var consulta = await CorpoAsync(resposta);

        Assert.Equal(2, consulta.GetProperty("totalDeCompras").GetInt32());
        Assert.Equal(260m, consulta.GetProperty("total").GetDecimal());
        var linha = Assert.Single(consulta.GetProperty("fornecedores").EnumerateArray());
        Assert.Equal(r.Fornecedor, linha.GetProperty("fornecedorId").GetGuid());
        Assert.Equal(2, linha.GetProperty("compras").GetInt32());
        Assert.Equal("2026-11-20", linha.GetProperty("ultimaCompra").GetString());
    }

    [Theory]
    [InlineData("de=2026-11-30&ate=2026-11-01")]
    [InlineData("de=2020-01-01&ate=2026-11-01")]
    public async Task Por_fornecedor_recusa_periodo_invalido(string consulta)
    {
        var resposta = await _ana.GetAsync(U($"/api/compras/por-fornecedor?{consulta}"));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [Fact]
    public async Task Resumo_do_fornecedor_conta_a_historia_sem_as_canceladas_e_respeita_a_empresa()
    {
        var r = await ReferenciasAsync(_ana);
        await RegistrarAsync(_ana, Compra(r));
        var cancelada = (await RegistrarAsync(_ana, Compra(r, data: "2026-12-01"))).GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/compras/{cancelada}/cancelar"), new { motivo = "Duplicada" });

        var resumo = await CorpoAsync(await _ana.GetAsync(U($"/api/compras/fornecedor/{r.Fornecedor}/resumo")));
        var daBia = await CorpoAsync(await _bia.GetAsync(U($"/api/compras/fornecedor/{r.Fornecedor}/resumo")));

        Assert.Equal(1, resumo.GetProperty("compras").GetInt32());
        Assert.Equal(130m, resumo.GetProperty("totalComprado").GetDecimal());
        Assert.Equal("2026-11-16", resumo.GetProperty("ultimaCompra").GetString());
        Assert.Equal(0, daBia.GetProperty("compras").GetInt32());
        Assert.Equal(JsonValueKind.Null, daBia.GetProperty("ultimaCompra").ValueKind);
    }

    [Theory]
    [InlineData("CMP-000002")]
    [InlineData("cmp-2")]
    [InlineData("2")]
    public async Task Busca_pelo_numero_da_compra_acha_so_ela(string busca)
    {
        var r = await ReferenciasAsync(_ana);
        await RegistrarAsync(_ana, Compra(r));
        await RegistrarAsync(_ana, Compra(r));

        var lista = await CorpoAsync(await _ana.GetAsync(U($"/api/compras?busca={Uri.EscapeDataString(busca)}")));

        var compra = Assert.Single(lista.GetProperty("itens").EnumerateArray());
        Assert.Equal("CMP-000002", compra.GetProperty("referencia").GetString());
    }

    [Fact]
    public async Task Numero_que_nao_e_de_compra_continua_buscando_pelo_texto()
    {
        var r = await ReferenciasAsync(_ana);
        await RegistrarAsync(_ana, Compra(r));
        await RegistrarAsync(_ana, Compra(r));

        // "123" não é número de nenhuma compra, mas é a nota das duas.
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/compras?busca=123")));

        Assert.Equal(2, lista.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Totais_seguem_a_busca_e_os_filtros_da_lista()
    {
        var r = await ReferenciasAsync(_ana);
        var outro = await CriarAsync(_ana, "/api/compras/fornecedores", new { nome = Nome("Aviamentos") });
        await RegistrarAsync(_ana, Compra(r));
        var cancelada = (await RegistrarAsync(_ana, Compra(r))).GetProperty("id").GetGuid();
        await RegistrarAsync(_ana, Compra(r with { Fornecedor = outro }, itens: [new { descricao = "Linha", unidade = "un", quantidade = 1m, valorUnitario = 50m }], desconto: 0m, frete: 0m));
        await _ana.PostAsJsonAsync(U($"/api/compras/{cancelada}/cancelar"), new { motivo = "Duplicada" });

        var todas = await CorpoAsync(await _ana.GetAsync(U("/api/compras/totais")));
        var doOutro = await CorpoAsync(await _ana.GetAsync(U($"/api/compras/totais?filtro=fornecedorId:{outro}")));
        var porNumero = await CorpoAsync(await _ana.GetAsync(U("/api/compras/totais?busca=CMP-000002")));

        Assert.Equal(180m, todas.GetProperty("comprado").GetDecimal());
        Assert.Equal(2, todas.GetProperty("registradas").GetInt32());
        Assert.Equal(130m, todas.GetProperty("cancelado").GetDecimal());
        Assert.Equal(1, todas.GetProperty("canceladas").GetInt32());
        Assert.Equal(50m, doOutro.GetProperty("comprado").GetDecimal());
        Assert.Equal(0m, doOutro.GetProperty("cancelado").GetDecimal());
        Assert.Equal(0m, porNumero.GetProperty("comprado").GetDecimal());
        Assert.Equal(130m, porNumero.GetProperty("cancelado").GetDecimal());
    }
}
