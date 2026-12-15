using ClezarERP.Api.Infraestrutura.Manutencao;
using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>Desfazer e vincular na conciliação, resultado por categoria, contas recorrentes e o "hoje" de Brasília.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class MelhoriasDoFinanceiroTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static DateOnly Hoje => RelogioDoBrasil.Hoje(RelogioDoBrasil.Instancia);

    private static string Dia(int deslocamento) => Hoje.AddDays(deslocamento).ToString("yyyy-MM-dd");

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

    private static async Task<decimal> SaldoAsync(HttpClient c, Guid conta)
    {
        var saldos = await CorpoAsync(await c.GetAsync(U("/api/financeiro/extrato/saldos")));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == conta).GetProperty("saldo").GetDecimal();
    }

    private static Task<Guid> ClienteAsync(HttpClient c) => CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });

    private static async Task<Guid> ReceberAsync(HttpClient c, Guid cliente, decimal valor, string vencimento, Guid? categoria = null)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), new { clienteId = cliente, descricao = "Venda", valor, parcelas = 1, emissao = vencimento, primeiroVencimento = vencimento, categoriaFinanceiraId = categoria });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r))[0].GetProperty("id").GetGuid();
    }

    private static string Ofx(params (string Fitid, string Data, string Valor, string Memo)[] lancamentos)
    {
        var texto = new StringBuilder("OFXHEADER:100\nDATA:OFXSGML\nCHARSET:1252\n\n<OFX><BANKTRANLIST>\n");
        foreach (var (fitid, data, valor, memo) in lancamentos)
        {
            texto.Append(System.Globalization.CultureInfo.InvariantCulture, $"<STMTTRN>\n<DTPOSTED>{data}120000\n<TRNAMT>{valor}\n<FITID>{fitid}\n<MEMO>{memo}\n</STMTTRN>\n");
        }

        return texto.Append("</BANKTRANLIST></OFX>").ToString();
    }

    private static async Task<Guid> ImportarUmaAsync(HttpClient c, Guid conta, string valor, string fitid = "Z1")
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/conciliacao/extratos"), new { contaBancariaId = conta, nomeDoArquivo = "x.ofx", conteudoBase64 = Convert.ToBase64String(Encoding.Latin1.GetBytes(Ofx((fitid, Hoje.ToString("yyyyMMdd"), valor, "DEPOSITO")))) });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var itens = (await CorpoAsync(await c.GetAsync(U($"/api/financeiro/conciliacao/transacoes?filtro=conta:{conta}")))).GetProperty("itens");
        return itens.EnumerateArray().Single(t => t.GetProperty("fitid").GetString() == fitid).GetProperty("id").GetGuid();
    }

    [Fact]
    public void O_hoje_do_sistema_e_o_de_brasilia_mesmo_com_o_servidor_em_utc()
    {
        var relogio = RelogioDoBrasil.Instancia;
        // 01:00 UTC já é o dia seguinte em UTC, mas em Brasília (UTC-3) ainda é o dia anterior, às 22h.
        var utc = new DateTimeOffset(2026, 11, 17, 1, 0, 0, TimeSpan.Zero);
        var brasilia = TimeZoneInfo.ConvertTime(utc, relogio.LocalTimeZone);
        Assert.Equal(new DateTime(2026, 11, 16, 22, 0, 0), brasilia.DateTime);
        Assert.Equal(TimeSpan.FromHours(-3), relogio.LocalTimeZone.GetUtcOffset(utc));
    }

    [Fact]
    public async Task Desfazer_a_conciliacao_estorna_as_baixas_que_ela_lancou_e_volta_o_lancamento_a_pendente()
    {
        var conta = await ContaCorrenteAsync(_ana, saldoInicial: 100m);
        var cliente = await ClienteAsync(_ana);
        var titulo = await ReceberAsync(_ana, cliente, 80m, Dia(-1));
        var transacao = await ImportarUmaAsync(_ana, conta, "78.00");
        await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { titulo } });
        Assert.Equal(178m, await SaldoAsync(_ana, conta));

        var desfeita = await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/desfazer"), new { motivo = "Título errado" });
        Assert.Equal(HttpStatusCode.OK, desfeita.StatusCode);
        Assert.Equal("Pendente", (await CorpoAsync(desfeita)).GetProperty("status").GetString());
        Assert.Equal(100m, await SaldoAsync(_ana, conta));

        var tituloDepois = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{titulo}")));
        Assert.Equal("Aberto", tituloDepois.GetProperty("status").GetString());
        var baixa = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas"))))[0];
        Assert.Contains("Título errado", baixa.GetProperty("motivoDoEstorno").GetString());

        // Pode conciliar de novo, agora direito; e não se desfaz o que está pendente.
        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/desfazer"), new { motivo = "de novo" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/conciliar"), new { tituloIds = new[] { titulo } })).StatusCode);
    }

    [Fact]
    public async Task Vincular_uma_baixa_que_ja_existe_nao_lanca_nada_novo_e_desfazer_so_solta_o_vinculo()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var titulo = await ReceberAsync(_ana, cliente, 50m, Dia(-2));
        var baixou = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas"), new { data = Dia(-1), valor = 50m, juros = 0, multa = 0, desconto = 0, contaBancariaId = conta });
        Assert.Equal(HttpStatusCode.OK, baixou.StatusCode);
        var transacao = await ImportarUmaAsync(_ana, conta, "50.00");

        var existentes = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/baixas-existentes")))).EnumerateArray().ToList();
        var baixa = Assert.Single(existentes);
        Assert.Equal(50m, baixa.GetProperty("movimentado").GetDecimal());
        var baixaId = baixa.GetProperty("baixaId").GetGuid();

        var vinculada = await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/vincular"), new { baixaIds = new[] { baixaId } });
        Assert.Equal(HttpStatusCode.OK, vinculada.StatusCode);
        Assert.Equal(50m, await SaldoAsync(_ana, conta));
        Assert.Equal("Conciliada", (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes?filtro=conta:{conta}")))).GetProperty("itens")[0].GetProperty("status").GetString());

        // A baixa já vinculada não volta a ser oferecida, e desfazer não estorna o que não foi a conciliação que lançou.
        Assert.Equal(HttpStatusCode.OK, (await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/desfazer"), new { motivo = "" })).StatusCode);
        Assert.Equal(50m, await SaldoAsync(_ana, conta));
        Assert.Equal("Quitado", (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{titulo}")))).GetProperty("status").GetString());
        Assert.Single((await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/baixas-existentes")))).EnumerateArray());
    }

    [Fact]
    public async Task Vincular_recusa_soma_que_nao_bate_com_o_banco()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var titulo = await ReceberAsync(_ana, cliente, 50m, Dia(-2));
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{titulo}/baixas"), new { data = Dia(-1), valor = 50m, juros = 0, multa = 0, desconto = 0, contaBancariaId = conta });
        var transacao = await ImportarUmaAsync(_ana, conta, "49.00");
        var baixaId = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/baixas-existentes"))))[0].GetProperty("baixaId").GetGuid();

        var r = await _ana.PostAsJsonAsync(U($"/api/financeiro/conciliacao/transacoes/{transacao}/vincular"), new { baixaIds = new[] { baixaId } });
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.Contains("somam", await r.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Resultado_por_categoria_separa_receitas_taxas_e_despesas_pelo_caixa()
    {
        var conta = await ContaCorrenteAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var receita = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Vendas"), natureza = "Receita" });
        var despesa = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Aluguel"), natureza = "Despesa" });
        var venda = await ReceberAsync(_ana, cliente, 300m, Dia(-1), receita);
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{venda}/baixas"), new { data = Dia(0), valor = 300m, juros = 5m, multa = 0, desconto = 0, taxa = 9m, contaBancariaId = conta });
        var aluguel = (await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-pagar"), new { descricao = "Aluguel", valor = 100m, parcelas = 1, emissao = Dia(-1), primeiroVencimento = Dia(-1), categoriaFinanceiraId = despesa })))[0].GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-pagar/{aluguel}/baixas"), new { data = Dia(0), valor = 100m, juros = 0, multa = 0, desconto = 10m, contaBancariaId = conta });

        // Uma baixa estornada não conta.
        var cancelada = await ReceberAsync(_ana, cliente, 40m, Dia(-1), receita);
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{cancelada}/baixas"), new { data = Dia(0), valor = 40m, juros = 0, multa = 0, desconto = 0, contaBancariaId = conta });
        var baixaCancelada = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{cancelada}/baixas"))))[0].GetProperty("id").GetGuid();
        await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{cancelada}/baixas/{baixaCancelada}/estornar"), new { motivo = "Engano" });

        var resultado = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/resultado-por-categoria?de={Dia(0)}&ate={Dia(0)}")));
        Assert.Equal(305m, resultado.GetProperty("totalReceitas").GetDecimal());
        Assert.Equal(9m, resultado.GetProperty("totalTaxas").GetDecimal());
        Assert.Equal(90m, resultado.GetProperty("totalDespesas").GetDecimal());
        Assert.Equal(206m, resultado.GetProperty("resultado").GetDecimal());
        Assert.Equal(305m, Assert.Single(resultado.GetProperty("receitas").EnumerateArray()).GetProperty("valor").GetDecimal());
        Assert.Equal(90m, Assert.Single(resultado.GetProperty("despesas").EnumerateArray()).GetProperty("valor").GetDecimal());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.GetAsync(U($"/api/financeiro/resultado-por-categoria?de={Dia(0)}&ate={Dia(-5)}"))).StatusCode);
    }

    [Fact]
    public async Task Conta_recorrente_gera_um_titulo_por_mes_sem_duplicar_e_respeita_o_fim_e_o_dia_curto()
    {
        var categoria = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Aluguel"), natureza = "Despesa" });
        var inicio = new DateOnly(Hoje.Year, Hoje.Month, 1).AddMonths(-2);
        var recorrente = await CriarAsync(_ana, "/api/financeiro/contas-recorrentes", new { nome = Nome("Aluguel loja"), valor = 1200m, diaDoVencimento = 31, categoriaFinanceiraId = categoria, inicio = inicio.ToString("yyyy-MM-dd"), observacao = "Contrato 2026" });

        // Do início (2 meses atrás) até o mês de hoje: 3 títulos, o do mês curto no último dia.
        var primeira = await _ana.PostAsync(U("/api/financeiro/contas-recorrentes/gerar"), null);
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        var geracao = await CorpoAsync(primeira);
        Assert.Equal((3, 1, 0), (geracao.GetProperty("titulosGerados").GetInt32(), geracao.GetProperty("contasRecorrentes").GetInt32(), geracao.GetProperty("comFalha").GetInt32()));

        var titulos = (await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar?ordenar=vencimento")))).GetProperty("itens").EnumerateArray().ToList();
        Assert.Equal(3, titulos.Count);
        Assert.All(titulos, t => Assert.Equal(1200m, t.GetProperty("valor").GetDecimal()));
        Assert.All(titulos, t => Assert.Equal("ContaRecorrente", t.GetProperty("origemTipo").GetString()));
        Assert.All(titulos, t => Assert.Equal(recorrente, t.GetProperty("origemId").GetGuid()));
        Assert.All(titulos, t => Assert.Equal(DateTime.DaysInMonth(DateOnly.Parse(t.GetProperty("vencimento").GetString()!).Year, DateOnly.Parse(t.GetProperty("vencimento").GetString()!).Month) >= 31 ? 31 : DateTime.DaysInMonth(DateOnly.Parse(t.GetProperty("vencimento").GetString()!).Year, DateOnly.Parse(t.GetProperty("vencimento").GetString()!).Month), DateOnly.Parse(t.GetProperty("vencimento").GetString()!).Day));

        // Rodar de novo não duplica; pedir mais um mês gera só esse.
        Assert.Equal(0, (await CorpoAsync(await _ana.PostAsync(U("/api/financeiro/contas-recorrentes/gerar"), null))).GetProperty("titulosGerados").GetInt32());
        var proximo = new DateOnly(Hoje.Year, Hoje.Month, 1).AddMonths(1).ToString("yyyy-MM-dd");
        Assert.Equal(1, (await CorpoAsync(await _ana.PostAsync(U($"/api/financeiro/contas-recorrentes/gerar?ate={proximo}"), null))).GetProperty("titulosGerados").GetInt32());
        Assert.Equal(4, (await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar")))).GetProperty("total").GetInt32());

        // A de outra empresa não gera nada nem aparece.
        Assert.Equal(0, (await CorpoAsync(await _bia.PostAsync(U("/api/financeiro/contas-recorrentes/gerar"), null))).GetProperty("titulosGerados").GetInt32());
    }

    [Fact]
    public async Task Conta_recorrente_com_fim_para_de_gerar_e_exige_categoria_de_despesa()
    {
        var despesa = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Luz"), natureza = "Despesa" });
        var receita = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Vendas"), natureza = "Receita" });
        var primeiroDoMes = new DateOnly(Hoje.Year, Hoje.Month, 1);

        var comReceita = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-recorrentes"), new { nome = Nome("Luz"), valor = 90m, diaDoVencimento = 10, categoriaFinanceiraId = receita, inicio = primeiroDoMes.ToString("yyyy-MM-dd") });
        Assert.Equal(HttpStatusCode.BadRequest, comReceita.StatusCode);

        await CriarAsync(_ana, "/api/financeiro/contas-recorrentes", new { nome = Nome("Internet"), valor = 120m, diaDoVencimento = 5, categoriaFinanceiraId = despesa, inicio = primeiroDoMes.AddMonths(-3).ToString("yyyy-MM-dd"), fim = primeiroDoMes.AddMonths(-2).ToString("yyyy-MM-dd") });
        var geracao = await CorpoAsync(await _ana.PostAsync(U("/api/financeiro/contas-recorrentes/gerar"), null));
        Assert.Equal(2, geracao.GetProperty("titulosGerados").GetInt32());

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsync(U($"/api/financeiro/contas-recorrentes/gerar?ate={primeiroDoMes.AddMonths(13):yyyy-MM-dd}"), null)).StatusCode);
    }

    [Fact]
    public async Task Job_diario_gera_as_recorrentes_com_antecedencia_e_nao_repete()
    {
        var categoria = await CriarAsync(_ana, "/api/financeiro/categorias-financeiras", new { nome = Nome("Aluguel"), natureza = "Despesa" });
        var primeiroDoMes = new DateOnly(Hoje.Year, Hoje.Month, 1);
        await CriarAsync(_ana, "/api/financeiro/contas-recorrentes", new { nome = Nome("Contador"), valor = 300m, diaDoVencimento = 5, categoriaFinanceiraId = categoria, inicio = primeiroDoMes.ToString("yyyy-MM-dd") });
        using var job = ActivatorUtilities.CreateInstance<GeracaoDiariaDeRecorrentes>(_api.Services);

        await job.GerarTodasAsync(CancellationToken.None);
        await job.GerarTodasAsync(CancellationToken.None);

        var esperados = Hoje.AddDays(15).Month == Hoje.Month ? 1 : 2;
        Assert.Equal(esperados, (await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/contas-a-pagar")))).GetProperty("total").GetInt32());
    }
}
