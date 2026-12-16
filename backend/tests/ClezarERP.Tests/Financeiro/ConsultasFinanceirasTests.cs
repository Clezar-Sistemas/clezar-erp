using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>Totais das listas de títulos, fluxo de caixa projetado, agenda do cartão e posição financeira de uma pessoa.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ConsultasFinanceirasTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static string Dia(int deslocamento) => RelogioDoBrasil.Hoje(RelogioDoBrasil.Instancia).AddDays(deslocamento).ToString("yyyy-MM-dd");

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<Guid> CriarAsync(HttpClient c, string url, object corpo)
    {
        var r = await c.PostAsJsonAsync(U(url), corpo);
        Assert.True(r.StatusCode == HttpStatusCode.Created, await r.Content.ReadAsStringAsync());
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    private static Task<Guid> ContaAsync(HttpClient c, decimal saldoInicial = 0) =>
        CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Conta"), tipo = "Caixa", saldoInicial });

    private static Task<Guid> ClienteAsync(HttpClient c) => CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });

    private static Task<Guid> CategoriaAsync(HttpClient c, string natureza) =>
        CriarAsync(c, "/api/financeiro/categorias-financeiras", new { nome = Nome("Cat"), natureza });

    private static async Task<Guid> ReceberAsync(HttpClient c, Guid cliente, decimal valor, string vencimento, Guid? meio = null, string? bandeira = null)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), new { clienteId = cliente, descricao = "Venda", valor, parcelas = 1, emissao = vencimento, primeiroVencimento = vencimento, meioDePagamentoId = meio, bandeira });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r))[0].GetProperty("id").GetGuid();
    }

    private static async Task<Guid> PagarAsync(HttpClient c, Guid categoria, decimal valor, string vencimento, Guid? fornecedor = null)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { fornecedorId = fornecedor, descricao = "Conta", valor, parcelas = 1, emissao = vencimento, primeiroVencimento = vencimento, categoriaFinanceiraId = categoria });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r))[0].GetProperty("id").GetGuid();
    }

    private static Task<HttpResponseMessage> BaixarAsync(HttpClient c, string lado, Guid id, Guid conta, decimal valor) =>
        c.PostAsJsonAsync(U($"/api/financeiro/{lado}/{id}/baixas"), new { data = Dia(0), valor, juros = 0, multa = 0, desconto = 0, contaBancariaId = conta });

    [Fact]
    public async Task Totais_da_lista_separam_vencido_a_vencer_e_quitado_e_respeitam_os_filtros()
    {
        var conta = await ContaAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        await ReceberAsync(_ana, cliente, 100m, Dia(-5));
        var parcial = await ReceberAsync(_ana, cliente, 200m, Dia(10));
        await ReceberAsync(_ana, cliente, 50m, Dia(20));
        var quitado = await ReceberAsync(_ana, cliente, 70m, Dia(-1));
        await BaixarAsync(_ana, "contas-a-receber", parcial, conta, 80m);
        await BaixarAsync(_ana, "contas-a-receber", quitado, conta, 70m);

        var totais = await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-receber/totais")));
        Assert.Equal(100m + 120m + 50m, totais.GetProperty("aberto").GetDecimal());
        Assert.Equal(100m, totais.GetProperty("vencido").GetDecimal());
        Assert.Equal(170m, totais.GetProperty("aVencer").GetDecimal());
        Assert.Equal(70m, totais.GetProperty("quitado").GetDecimal());
        Assert.Equal(4, totais.GetProperty("quantidade").GetInt32());

        // Os mesmos filtros da lista valem nos totais.
        var doPeriodo = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/totais?filtro=vencimento:{Dia(5)}..{Dia(15)}")));
        Assert.Equal(120m, doPeriodo.GetProperty("aberto").GetDecimal());
        Assert.Equal(1, doPeriodo.GetProperty("quantidade").GetInt32());
    }

    [Fact]
    public async Task Totais_de_pagar_nao_misturam_com_os_de_receber_nem_com_os_de_outra_empresa()
    {
        var categoria = await CategoriaAsync(_ana, "Despesa");
        await PagarAsync(_ana, categoria, 300m, Dia(3));

        var pagar = await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar/totais")));
        Assert.Equal(300m, pagar.GetProperty("aberto").GetDecimal());
        var receber = await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-receber/totais")));
        Assert.Equal(0m, receber.GetProperty("aberto").GetDecimal());
        var daBia = await CorpoAsync(await _bia.GetAsync(U("/api/financeiro/contas-a-pagar/totais")));
        Assert.Equal(0m, daBia.GetProperty("aberto").GetDecimal());
    }

    [Fact]
    public async Task Fluxo_de_caixa_projeta_o_saldo_dia_a_dia_e_separa_o_atrasado()
    {
        await ContaAsync(_ana, saldoInicial: 1000m);
        var cliente = await ClienteAsync(_ana);
        var categoria = await CategoriaAsync(_ana, "Despesa");
        await ReceberAsync(_ana, cliente, 400m, Dia(2));
        await PagarAsync(_ana, categoria, 150m, Dia(2));
        await PagarAsync(_ana, categoria, 100m, Dia(5));
        await ReceberAsync(_ana, cliente, 60m, Dia(-3));
        await PagarAsync(_ana, categoria, 25m, Dia(-1));
        await ReceberAsync(_ana, cliente, 999m, Dia(60));

        var fluxo = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/fluxo-de-caixa?de={Dia(0)}&ate={Dia(7)}")));
        Assert.Equal(1000m, fluxo.GetProperty("saldoAtual").GetDecimal());
        Assert.Equal(60m, fluxo.GetProperty("atrasadoAReceber").GetDecimal());
        Assert.Equal(25m, fluxo.GetProperty("atrasadoAPagar").GetDecimal());
        Assert.Equal(400m, fluxo.GetProperty("totalAReceber").GetDecimal());
        Assert.Equal(250m, fluxo.GetProperty("totalAPagar").GetDecimal());
        Assert.Equal(1150m, fluxo.GetProperty("saldoProjetado").GetDecimal());

        var dias = fluxo.GetProperty("dias").EnumerateArray().ToList();
        Assert.Equal(8, dias.Count);
        Assert.Equal(Dia(0), dias[0].GetProperty("data").GetString());
        Assert.Equal(1000m, dias[1].GetProperty("saldoAcumulado").GetDecimal());
        Assert.Equal(250m, dias[2].GetProperty("saldo").GetDecimal());
        Assert.Equal(1250m, dias[2].GetProperty("saldoAcumulado").GetDecimal());
        Assert.Equal(1150m, dias[5].GetProperty("saldoAcumulado").GetDecimal());
    }

    [Fact]
    public async Task Fluxo_de_caixa_recusa_periodo_invertido_ou_longo_demais()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"/api/financeiro/fluxo-de-caixa?de={Dia(5)}&ate={Dia(1)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"/api/financeiro/fluxo-de-caixa?de={Dia(0)}&ate={Dia(400)}"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _ana.GetAsync(U("/api/financeiro/fluxo-de-caixa"))).StatusCode);
    }

    [Fact]
    public async Task Agenda_do_cartao_mostra_bruto_taxa_e_liquido_por_dia_e_meio()
    {
        var conta = await ContaAsync(_ana);
        var meio = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Débito Stone"),
            tipo = "CartaoDeDebito",
            aceitaParcelas = false,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            contaBancariaId = conta,
            prazoEmDiasUteis = 1,
            taxas = new object[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 2m } },
        });
        var dinheiro = await CriarAsync(_ana, "/api/financeiro/meios-de-pagamento", new { nome = Nome("Dinheiro"), tipo = "Dinheiro", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, prazoEmDiasUteis = 0, taxas = Array.Empty<object>() });
        var cliente = await ClienteAsync(_ana);
        await ReceberAsync(_ana, cliente, 100m, Dia(3), meio);
        await ReceberAsync(_ana, cliente, 200m, Dia(3), meio);
        await ReceberAsync(_ana, cliente, 500m, Dia(3), dinheiro);

        var agenda = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/agenda-do-cartao?de={Dia(0)}&ate={Dia(10)}")));
        var dia = Assert.Single(agenda.GetProperty("dias").EnumerateArray());
        Assert.Equal(2, dia.GetProperty("titulos").GetInt32());
        Assert.Equal(300m, dia.GetProperty("bruto").GetDecimal());
        Assert.Equal(6m, dia.GetProperty("taxa").GetDecimal());
        Assert.Equal(294m, dia.GetProperty("liquido").GetDecimal());
        Assert.Equal(294m, agenda.GetProperty("totalLiquido").GetDecimal());
    }

    [Fact]
    public async Task Posicao_da_pessoa_soma_o_que_ela_deve_e_o_que_a_empresa_deve_a_ela()
    {
        var conta = await ContaAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        await ReceberAsync(_ana, cliente, 100m, Dia(-2));
        var segunda = await ReceberAsync(_ana, cliente, 300m, Dia(9));
        await BaixarAsync(_ana, "contas-a-receber", segunda, conta, 120m);

        var posicao = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/posicao/{cliente}")));
        Assert.Equal(280m, posicao.GetProperty("aReceberAberto").GetDecimal());
        Assert.Equal(100m, posicao.GetProperty("aReceberVencido").GetDecimal());
        Assert.Equal(120m, posicao.GetProperty("jaRecebido").GetDecimal());
        Assert.Equal(0m, posicao.GetProperty("aPagarAberto").GetDecimal());

        // Outra empresa não enxerga nada dessa pessoa.
        var daBia = await CorpoAsync(await _bia.GetAsync(U($"/api/financeiro/posicao/{cliente}")));
        Assert.Equal(0m, daBia.GetProperty("aReceberAberto").GetDecimal());
    }
}
