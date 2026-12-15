using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>
/// Substituição financeira: a venda no cartão antecipada deixa as parcelas do cliente e um título da operadora no lugar delas, e a troca
/// manual de títulos (5 do cliente por 1 ou 2) registra a diferença sem mexer no caixa.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class SubstituicaoFinanceiraTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static Task<Guid> ClienteAsync(HttpClient c) => CriarAsync(c, "/api/vendas/clientes", new { nome = Nome("Cliente") });

    private static Task<Guid> ContaAsync(HttpClient c) => CriarAsync(c, "/api/financeiro/contas-bancarias", new { nome = Nome("Conta"), tipo = "Caixa", saldoInicial = 0m });

    /// <summary>O meio "Crédito Stone": cai tudo junto, e a operadora Stone é quem paga.</summary>
    private static async Task<(Guid Meio, Guid Operadora)> MeioComOperadoraAsync(HttpClient c)
    {
        var operadora = await CriarAsync(c, "/api/financeiro/operadoras", new { nome = Nome("Stone") });
        var conta = await ContaAsync(c);
        var meio = await CriarAsync(c, "/api/financeiro/meios-de-pagamento", new
        {
            nome = Nome("Crédito Stone"),
            tipo = "CartaoDeCredito",
            aceitaParcelas = true,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            contaBancariaId = conta,
            prazoEmDiasUteis = 1,
            modo = "TudoJunto",
            operadoraId = operadora,
            taxas = new object[] { new { bandeira = "Qualquer", parcelas = 2, taxaPercentual = 4m }, new { bandeira = "Qualquer", parcelas = 1, taxaPercentual = 2m } },
        });
        return (meio, operadora);
    }

    private static object Receber(Guid cliente, decimal valor, int parcelas, string emissao, Guid? meio = null, string? bandeira = null) =>
        new { clienteId = cliente, descricao = "Venda de pijamas", valor, parcelas, emissao, primeiroVencimento = (string?)null, meioDePagamentoId = meio, bandeira, categoriaFinanceiraId = (Guid?)null };

    private static async Task<JsonElement> ListaCriadaAsync(HttpResponseMessage r)
    {
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    [Fact]
    public async Task Credito_parcelado_com_operadora_deixa_as_parcelas_do_cliente_substituidas_por_um_titulo_da_operadora()
    {
        var (meio, operadora) = await MeioComOperadoraAsync(_ana);
        var cliente = await ClienteAsync(_ana);

        var titulos = await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 300m, 2, "2026-11-13", meio)));

        Assert.Equal(3, titulos.GetArrayLength());
        var doCliente = titulos.EnumerateArray().Where(t => t.GetProperty("operadoraId").ValueKind != JsonValueKind.String).OrderBy(t => t.GetProperty("parcela").GetInt32()).ToList();
        Assert.Equal(2, doCliente.Count);
        Assert.All(doCliente, t => Assert.Equal("Substituido", t.GetProperty("status").GetString()));
        Assert.Equal([150m, 150m], doCliente.Select(t => t.GetProperty("valor").GetDecimal()));
        Assert.Equal([1, 2], doCliente.Select(t => t.GetProperty("parcela").GetInt32()));

        var daOperadora = Assert.Single(titulos.EnumerateArray(), t => t.GetProperty("operadoraId").ValueKind == JsonValueKind.String);
        Assert.Equal(operadora, daOperadora.GetProperty("operadoraId").GetGuid());
        // Quem comprou continua no título; quem paga é a operadora.
        Assert.Equal(cliente, daOperadora.GetProperty("clienteId").GetGuid());
        Assert.StartsWith("Stone", daOperadora.GetProperty("pagador").GetString(), StringComparison.Ordinal);
        Assert.StartsWith("Cliente", daOperadora.GetProperty("pessoa").GetString(), StringComparison.Ordinal);
        Assert.Equal("Aberto", daOperadora.GetProperty("status").GetString());
        Assert.Equal(300m, daOperadora.GetProperty("valor").GetDecimal());
        Assert.Equal(4m, daOperadora.GetProperty("taxaPercentual").GetDecimal());
        Assert.Equal(288m, daOperadora.GetProperty("valorLiquidoPrevisto").GetDecimal());
        Assert.Equal("2026-11-16", daOperadora.GetProperty("vencimento").GetString());

        // Os dois lados apontam para a mesma substituição automática.
        var referencia = daOperadora.GetProperty("substituicaoDeOrigemReferencia").GetString();
        Assert.StartsWith("SUB-", referencia);
        Assert.All(doCliente, t => Assert.Equal(referencia, t.GetProperty("substituicaoReferencia").GetString()));
    }

    [Fact]
    public async Task Credito_a_vista_com_operadora_continua_um_titulo_so()
    {
        var (meio, _) = await MeioComOperadoraAsync(_ana);
        var cliente = await ClienteAsync(_ana);

        var titulos = await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 1, "2026-11-13", meio)));

        var titulo = Assert.Single(titulos.EnumerateArray());
        Assert.Equal("Aberto", titulo.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, titulo.GetProperty("substituicaoDeOrigemId").ValueKind);
    }

    [Fact]
    public async Task Os_totais_contam_so_o_titulo_novo_e_o_substituido_nao_recebe_baixa()
    {
        var (meio, _) = await MeioComOperadoraAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var titulos = await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 300m, 2, "2026-11-13", meio)));

        var totais = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/totais?filtro=clienteId:{cliente}")));
        // Só o título da operadora (R$ 300) conta: as parcelas substituídas ficam de fora.
        Assert.Equal(300m, totais.GetProperty("aberto").GetDecimal());

        var substituido = titulos.EnumerateArray().First(t => t.GetProperty("status").GetString() == "Substituido");
        var conta = await ContaAsync(_ana);
        var baixa = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{substituido.GetProperty("id").GetGuid()}/baixas"), new { data = "2026-11-16", valor = 150m, juros = 0m, multa = 0m, desconto = 0m, taxa = (decimal?)null, contaBancariaId = conta });
        Assert.Equal(HttpStatusCode.Conflict, baixa.StatusCode);

        var cancelar = await _ana.PostAsync(U($"/api/financeiro/contas-a-receber/{substituido.GetProperty("id").GetGuid()}/cancelar"), null);
        Assert.Equal(HttpStatusCode.Conflict, cancelar.StatusCode);
    }

    [Fact]
    public async Task Substituicao_manual_troca_tres_titulos_do_cliente_por_dois_e_registra_a_diferenca_sem_mexer_no_caixa()
    {
        var cliente = await ClienteAsync(_ana);
        var originais = new List<Guid>();
        for (var i = 0; i < 3; i++)
        {
            var criados = await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 1, "2026-11-02")));
            originais.Add(criados[0].GetProperty("id").GetGuid());
        }

        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = originais,
            novos = new object[] { new { valor = 150m, vencimento = "2026-12-10", descricao = (string?)null }, new { valor = 160m, vencimento = "2027-01-10", descricao = "Renegociado" } },
            operadoraId = (Guid?)null,
            observacao = "Cliente pediu para dividir",
        });

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var s = await CorpoAsync(r);
        Assert.StartsWith("SUB-", s.GetProperty("referencia").GetString());
        Assert.False(s.GetProperty("automatica").GetBoolean());
        Assert.Equal(300m, s.GetProperty("valorSubstituido").GetDecimal());
        Assert.Equal(310m, s.GetProperty("valorNovo").GetDecimal());
        Assert.Equal(10m, s.GetProperty("diferenca").GetDecimal());
        Assert.Equal(3, s.GetProperty("substituidos").GetArrayLength());
        Assert.All(s.GetProperty("substituidos").EnumerateArray(), t => Assert.Equal("Substituido", t.GetProperty("status").GetString()));

        var novos = s.GetProperty("novos").EnumerateArray().OrderBy(t => t.GetProperty("parcela").GetInt32()).ToList();
        Assert.Equal(2, novos.Count);
        Assert.Equal([150m, 160m], novos.Select(t => t.GetProperty("valor").GetDecimal()));
        Assert.Equal(cliente, novos[0].GetProperty("clienteId").GetGuid());
        Assert.Equal($"Substituição {s.GetProperty("referencia").GetString()}", novos[0].GetProperty("descricao").GetString());
        Assert.Equal("Renegociado", novos[1].GetProperty("descricao").GetString());
        Assert.All(novos, t => Assert.Equal("Aberto", t.GetProperty("status").GetString()));

        // Nada entrou nem saiu das contas.
        var extrato = await CorpoAsync(await _ana.GetAsync(U("/api/financeiro/extrato")));
        Assert.Equal(0, extrato.GetProperty("total").GetInt32());

        // Os trocados não valem mais: não se substitui de novo.
        var outra = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-02",
            titulosIds = new[] { originais[0] },
            novos = new object[] { new { valor = 100m, vencimento = "2026-12-20", descricao = (string?)null } },
            operadoraId = (Guid?)null,
            observacao = (string?)null,
        });
        Assert.Equal(HttpStatusCode.Conflict, outra.StatusCode);
    }

    [Fact]
    public async Task Substituir_um_titulo_parcial_separa_o_recebido_num_titulo_quitado()
    {
        var cliente = await ClienteAsync(_ana);
        var conta = await ContaAsync(_ana);
        var id = (await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 1, "2026-11-02"))))[0].GetProperty("id").GetGuid();
        var baixa = await _ana.PostAsJsonAsync(U($"/api/financeiro/contas-a-receber/{id}/baixas"), new { data = "2026-11-03", valor = 40m, juros = 0m, multa = 0m, desconto = 0m, taxa = (decimal?)null, contaBancariaId = conta });
        Assert.True(baixa.IsSuccessStatusCode);

        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = new[] { id },
            novos = new object[] { new { valor = 60m, vencimento = "2026-12-10", descricao = (string?)null } },
            operadoraId = (Guid?)null,
            observacao = (string?)null,
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var s = await CorpoAsync(r);
        Assert.Equal(60m, s.GetProperty("valorSubstituido").GetDecimal());
        var trocado = s.GetProperty("substituidos")[0];
        Assert.Equal(60m, trocado.GetProperty("valor").GetDecimal());

        var lista = (await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber?filtro=clienteId:{cliente}")))).GetProperty("itens").EnumerateArray().ToList();
        var quitado = Assert.Single(lista, t => t.GetProperty("status").GetString() == "Quitado");
        Assert.Equal(40m, quitado.GetProperty("valor").GetDecimal());
        Assert.Equal(0m, quitado.GetProperty("saldo").GetDecimal());
        Assert.Equal(s.GetProperty("referencia").GetString(), quitado.GetProperty("substituicaoDeOrigemReferencia").GetString());

        // A baixa foi junto, e o que foi recebido continua contando como quitado.
        var baixas = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/{quitado.GetProperty("id").GetGuid()}/baixas")));
        Assert.Equal(1, baixas.GetArrayLength());
        var totais = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/contas-a-receber/totais?filtro=clienteId:{cliente}")));
        Assert.Equal(40m, totais.GetProperty("quitado").GetDecimal());
        Assert.Equal(60m, totais.GetProperty("aberto").GetDecimal());
    }

    [Fact]
    public async Task Substituicao_manual_recusa_pessoas_diferentes_e_valor_zerado()
    {
        var a = await ClienteAsync(_ana);
        var b = await ClienteAsync(_ana);
        var t1 = (await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(a, 50m, 1, "2026-11-02"))))[0].GetProperty("id").GetGuid();
        var t2 = (await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(b, 50m, 1, "2026-11-02"))))[0].GetProperty("id").GetGuid();

        var misturadas = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = new[] { t1, t2 },
            novos = new object[] { new { valor = 100m, vencimento = "2026-12-20", descricao = (string?)null } },
            operadoraId = (Guid?)null,
            observacao = (string?)null,
        });
        Assert.Equal(HttpStatusCode.Conflict, misturadas.StatusCode);

        var zerado = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = new[] { t1 },
            novos = new object[] { new { valor = 0m, vencimento = "2026-12-20", descricao = (string?)null } },
            operadoraId = (Guid?)null,
            observacao = (string?)null,
        });
        Assert.Equal(HttpStatusCode.BadRequest, zerado.StatusCode);
    }

    [Fact]
    public async Task Substituicao_manual_pode_passar_a_divida_do_cliente_para_uma_operadora()
    {
        var (_, operadora) = await MeioComOperadoraAsync(_ana);
        var cliente = await ClienteAsync(_ana);
        var titulo = (await ListaCriadaAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 200m, 1, "2026-11-02"))))[0].GetProperty("id").GetGuid();

        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = new[] { titulo },
            novos = new object[] { new { valor = 200m, vencimento = "2026-12-05", descricao = (string?)null } },
            operadoraId = operadora,
            observacao = (string?)null,
        });

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var novo = (await CorpoAsync(r)).GetProperty("novos")[0];
        Assert.Equal(operadora, novo.GetProperty("operadoraId").GetGuid());
        Assert.Equal(cliente, novo.GetProperty("clienteId").GetGuid());
        Assert.StartsWith("Stone", novo.GetProperty("pagador").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Operadora_de_outra_empresa_nao_vale_no_meio_nem_na_substituicao()
    {
        var operadoraDaAna = await CriarAsync(_ana, "/api/financeiro/operadoras", new { nome = Nome("Stone") });

        var meio = await _bia.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), new
        {
            nome = Nome("Crédito"),
            tipo = "CartaoDeCredito",
            aceitaParcelas = true,
            quemPagaATaxa = "Empresa",
            aguardaConciliacao = true,
            prazoEmDiasUteis = 1,
            modo = "TudoJunto",
            operadoraId = operadoraDaAna,
            taxas = Array.Empty<object>(),
        });
        Assert.Equal(HttpStatusCode.BadRequest, meio.StatusCode);

        var cliente = await ClienteAsync(_bia);
        var titulo = (await ListaCriadaAsync(await _bia.PostAsJsonAsync(U("/api/financeiro/contas-a-receber"), Receber(cliente, 100m, 1, "2026-11-02"))))[0].GetProperty("id").GetGuid();
        var troca = await _bia.PostAsJsonAsync(U("/api/financeiro/contas-a-receber/substituicoes"), new
        {
            data = "2026-12-01",
            titulosIds = new[] { titulo },
            novos = new object[] { new { valor = 100m, vencimento = "2026-12-05", descricao = (string?)null } },
            operadoraId = operadoraDaAna,
            observacao = (string?)null,
        });
        Assert.Equal(HttpStatusCode.BadRequest, troca.StatusCode);
    }
}
