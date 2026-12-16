using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>Importação do OFX (sem duplicar) e conciliação: um crédito que paga vários títulos, a diferença virando taxa ou juros, débitos, e o isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ConciliacaoTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<Guid> ContaCorrenteAsync(HttpClient c, decimal saldoInicial = 0)
    {
        var banco = (await c.GetFromJsonAsync<JsonElement>(U("/api/financeiro/bancos?filtro=codigo:341"))).GetProperty("itens")[0].GetProperty("id").GetGuid();
        return await CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Itaú"), tipo = "ContaCorrente", bancoId = banco, saldoInicial });
    }

    private static Task<Guid> ClienteAsync(HttpClient c) => CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });

    private static async Task<decimal> SaldoAsync(HttpClient c, Guid conta)
    {
        var saldos = await CorpoAsync(await c.GetAsync(U("/api/financeiro/extrato/saldos")));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == conta).GetProperty("saldo").GetDecimal();
    }

    /// <summary>Um OFX no formato antigo: cada lançamento é (FITID, data aaaammdd, valor com ponto, descrição).</summary>
    private static string Ofx(params (string Fitid, string Data, string Valor, string Memo)[] lancamentos)
    {
        var texto = new StringBuilder("OFXHEADER:100\nDATA:OFXSGML\nENCODING:USASCII\nCHARSET:1252\n\n<OFX><BANKTRANLIST>\n");
        foreach (var (fitid, data, valor, memo) in lancamentos)
        {
            texto.Append(System.Globalization.CultureInfo.InvariantCulture, $"<STMTTRN>\n<TRNTYPE>OTHER\n<DTPOSTED>{data}120000[-3:BRT]\n<TRNAMT>{valor}\n<FITID>{fitid}\n<MEMO>{memo}\n</STMTTRN>\n");
        }

        return texto.Append("</BANKTRANLIST></OFX>").ToString();
    }

    private static string Data(int deslocamento) => Dia(deslocamento).Replace("-", "", StringComparison.Ordinal);

    private static Task<HttpResponseMessage> ImportarAsync(HttpClient c, Guid conta, string ofx, string arquivo = "extrato.ofx") =>
        c.PostAsJsonAsync(U("/api/financeiro/conciliacao/extratos"), new { contaBancariaId = conta, nomeDoArquivo = arquivo, conteudoBase64 = Convert.ToBase64String(Encoding.Latin1.GetBytes(ofx)) });

    private static async Task<JsonElement> TransacoesAsync(HttpClient c, Guid conta, string? status = null)
    {
        var filtro = $"filtro=conta:{conta}" + (status is null ? "" : $"&filtro=status:{status}");
        return (await CorpoAsync(await c.GetAsync(U($"/api/financeiro/conciliacao/transacoes?{filtro}")))).GetProperty("itens");
    }

    private static async Task<Guid> MeioDeCartaoAsync(HttpClient c, Guid conta, decimal taxa)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), new
        {
            nome = Nome("Débito Stone"),
            tipo = "CartaoDeDebito",
            aceitaParcelas = false,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            contaBancariaId = conta,
            prazoEmDiasUteis = 1,
            taxas = new object[] { new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = taxa } },
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> ReceberAsync(HttpClient c, Guid cliente, decimal valor, string vencimento, Guid? meio = null)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), new { clienteId = cliente, descricao = "Venda", valor, parcelas = 1, emissao = vencimento, primeiroVencimento = vencimento, meioDePagamentoId = meio });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r))[0].GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task Importar_grava_os_lancamentos_novos_e_nao_duplica_ao_importar_de_novo()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var ofx = Ofx(("F1", Data(-3), "288.00", "CRED STONE"), ("F2", Data(-2), "-150.50", "PAGTO LUZ"));

        var primeira = await ImportarAsync(_ana, conta, ofx);
        Assert.Equal(HttpStatusCode.Created, primeira.StatusCode);
        var resumo = await CorpoAsync(primeira);
        Assert.Equal((2, 2, 0), (resumo.GetProperty("transacoes").GetInt32(), resumo.GetProperty("novas").GetInt32(), resumo.GetProperty("repetidas").GetInt32()));

        // O mesmo arquivo de novo, agora com mais um lançamento: só o novo entra.
        var segunda = await CorpoAsync(await ImportarAsync(_ana, conta, Ofx(("F1", Data(-3), "288.00", "CRED STONE"), ("F2", Data(-2), "-150.50", "PAGTO LUZ"), ("F3", Data(-1), "10.00", "PIX"))));
        Assert.Equal((3, 1, 2), (segunda.GetProperty("transacoes").GetInt32(), segunda.GetProperty("novas").GetInt32(), segunda.GetProperty("repetidas").GetInt32()));

        var lancamentos = await TransacoesAsync(_ana, conta);
        Assert.Equal(3, lancamentos.GetArrayLength());
        Assert.All(lancamentos.EnumerateArray(), t => Assert.Equal("Pendente", t.GetProperty("status").GetString()));
        var extratos = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/extratos?filtro=conta:{conta}")));
        Assert.Equal(2, extratos.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Importar_recusa_caixa_arquivo_que_nao_e_ofx_e_conta_de_outra_empresa()
    {
        var caixa = await CriarAsync(_ana, "/api/financeiro/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 0 });
        var conta = await ContaCorrenteAsync(_ana);
        var daBia = await ContaCorrenteAsync(_bia);

        Assert.Equal(HttpStatusCode.BadRequest, (await ImportarAsync(_ana, caixa, Ofx(("F1", Data(-1), "1.00", "X")))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ImportarAsync(_ana, conta, "isto não é um extrato")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ImportarAsync(_ana, daBia, Ofx(("F1", Data(-1), "1.00", "X")))).StatusCode);
    }

    [Fact]
    public async Task Sugere_os_titulos_do_cartao_que_somam_o_credito_e_a_conciliacao_baixa_tudo_com_a_taxa()
    {
        var conta = await ContaCorrenteAsync(_ana, saldoInicial: 100m);
        var meio = await MeioDeCartaoAsync(_ana, conta, taxa: 2m);
        var cliente = await ClienteAsync(_ana);
        var a = await ReceberAsync(_ana, cliente, 100m, Dia(-2), meio);
        var b = await ReceberAsync(_ana, cliente, 200m, Dia(-2), meio);
        await ReceberAsync(_ana, cliente, 500m, Dia(-2));

        // 100 + 200 com 2% de taxa: a Stone deposita 294,00.
        await ImportarAsync(_ana, conta, Ofx(("D1", Data(0), "294.00", "CRED STONE")));
        var transacao = (await TransacoesAsync(_ana, conta))[0].GetProperty("id").GetGuid();

        var sugestoes = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/sugestoes")))).EnumerateArray().ToList();
        var melhor = sugestoes[0];
        Assert.Equal(0m, melhor.GetProperty("diferenca").GetDecimal());
        Assert.Equal(294m, melhor.GetProperty("esperado").GetDecimal());
        Assert.Equal([a, b], melhor.GetProperty("tituloIds").EnumerateArray().Select(i => i.GetGuid()).Order());

        var conciliar = await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { a, b } });
        Assert.Equal(HttpStatusCode.OK, conciliar.StatusCode);
        var resultado = await CorpoAsync(conciliar);
        Assert.Equal((2, 294m, 0m), (resultado.GetProperty("baixas").GetInt32(), resultado.GetProperty("movimentado").GetDecimal(), resultado.GetProperty("ajuste").GetDecimal()));

        // Os dois títulos quitados, a taxa de cada um na baixa e o extrato da conta com exatamente o que o banco depositou.
        var titulo = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{a}")));
        Assert.Equal("Quitado", titulo.GetProperty("status").GetString());
        var baixas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{b}/baixas")));
        Assert.Equal(4m, baixas[0].GetProperty("taxa").GetDecimal());
        Assert.Equal(100m + 294m, await SaldoAsync(_ana, conta));
        Assert.Equal("Conciliada", (await TransacoesAsync(_ana, conta))[0].GetProperty("status").GetString());

        // Não se concilia duas vezes.
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { a } })).StatusCode);
    }

    [Fact]
    public async Task Quando_o_banco_paga_menos_a_diferenca_vira_taxa_e_quando_paga_mais_vira_juros()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var menos = await ReceberAsync(_ana, cliente, 100m, Dia(-1));
        var mais = await ReceberAsync(_ana, cliente, 100m, Dia(-1));

        await ImportarAsync(_ana, conta, Ofx(("M1", Data(0), "97.00", "DEPOSITO"), ("M2", Data(0), "103.00", "DEPOSITO 2")));
        var lista = (await TransacoesAsync(_ana, conta)).EnumerateArray().ToDictionary(t => t.GetProperty("fitid").GetString()!, t => t.GetProperty("id").GetGuid());

        var r1 = await CorpoAsync(await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{lista["M1"]}/conciliar"), new { tituloIds = new[] { menos } }));
        Assert.Equal(3m, r1.GetProperty("ajuste").GetDecimal());
        var baixaMenos = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{menos}/baixas"))))[0];
        Assert.Equal(100m, baixaMenos.GetProperty("valor").GetDecimal());
        Assert.Equal(3m, baixaMenos.GetProperty("taxa").GetDecimal());
        Assert.Equal(97m, baixaMenos.GetProperty("valorMovimentado").GetDecimal());

        var r2 = await CorpoAsync(await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{lista["M2"]}/conciliar"), new { tituloIds = new[] { mais } }));
        Assert.Equal(-3m, r2.GetProperty("ajuste").GetDecimal());
        var baixaMais = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{mais}/baixas"))))[0];
        Assert.Equal(3m, baixaMais.GetProperty("juros").GetDecimal());
        Assert.Equal(200m, await SaldoAsync(_ana, conta));
    }

    [Fact]
    public async Task Debito_do_banco_concilia_com_conta_a_pagar_e_recusa_titulo_do_lado_errado()
    {
        var conta = await ContaCorrenteAsync(_ana, saldoInicial: 500m);
        var categoria = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Cat"), natureza = "Despesa" });
        var pagar = (await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "Luz", valor = 150m, parcelas = 1, emissao = Dia(-3), primeiroVencimento = Dia(-3), categoriaFinanceiraId = categoria })))[0].GetProperty("id").GetGuid();
        var cliente = await ClienteAsync(_ana);
        var receber = await ReceberAsync(_ana, cliente, 150m, Dia(-3));

        await ImportarAsync(_ana, conta, Ofx(("P1", Data(-1), "-150.00", "PAGTO LUZ")));
        var transacao = (await TransacoesAsync(_ana, conta))[0].GetProperty("id").GetGuid();

        var candidatos = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/candidatos")))).EnumerateArray().ToList();
        Assert.Equal(pagar, Assert.Single(candidatos).GetProperty("id").GetGuid());

        // Um débito não paga conta a receber.
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { receber } })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { pagar } })).StatusCode);
        Assert.Equal(350m, await SaldoAsync(_ana, conta));
        Assert.Equal("Quitado", (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-pagar/{pagar}")))).GetProperty("status").GetString());
    }

    [Fact]
    public async Task Ignorar_e_reabrir_um_lancamento_e_recusar_conciliar_o_ignorado()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var titulo = await ReceberAsync(_ana, cliente, 10m, Dia(-1));
        await ImportarAsync(_ana, conta, Ofx(("T1", Data(0), "10.00", "TARIFA")));
        var id = (await TransacoesAsync(_ana, conta))[0].GetProperty("id").GetGuid();

        var ignorada = await CorpoAsync(await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/ignorar"), new { motivo = "Já lançada à mão" }));
        Assert.Equal("Ignorada", ignorada.GetProperty("status").GetString());
        Assert.Equal("Já lançada à mão", ignorada.GetProperty("motivo").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/conciliar"), new { tituloIds = new[] { titulo } })).StatusCode);

        var reaberta = await CorpoAsync(await _ana.PostAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/reabrir"), null));
        Assert.Equal("Pendente", reaberta.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/conciliar"), new { tituloIds = new[] { titulo } })).StatusCode);
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_concilia_os_lancamentos_da_outra()
    {
        var conta = await ContaCorrenteAsync(_ana);
        await ImportarAsync(_ana, conta, Ofx(("E1", Data(0), "10.00", "PIX")));
        var id = (await TransacoesAsync(_ana, conta))[0].GetProperty("id").GetGuid();
        var clienteDaBia = await ClienteAsync(_bia);
        var tituloDaBia = await ReceberAsync(_bia, clienteDaBia, 10m, Dia(-1));

        Assert.Equal(0, (await CorpoAsync(await _bia.GetAsync(U("/api/financeiro/conciliacao/transacoes")))).GetProperty("total").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/sugestoes"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{id}/conciliar"), new { tituloIds = new[] { tituloDaBia } })).StatusCode);
    }
}
