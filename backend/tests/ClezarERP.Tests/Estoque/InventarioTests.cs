using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

/// <summary>A contagem do estoque ajusta o que difere, e só se o saldo continua o que a pessoa viu.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class InventarioTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<Loja> LojaAsync(HttpClient c, int saldoP = 10, int saldoM = 5, decimal? custo = 20m)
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
            custo,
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

    private static object Contagem(params (Guid Sku, int Contado, int Visto)[] itens) =>
        new { itens = itens.Select(i => new { skuId = i.Sku, contado = i.Contado, saldoVisto = i.Visto }), observacao = (string?)null };

    private static async Task<int> PecasAsync(HttpClient c) => (await CorpoAsync(await c.GetAsync(U("/api/estoque/posicao")))).GetProperty("pecas").GetInt32();

    [Fact]
    public async Task Inventario_ajusta_so_o_que_difere()
    {
        var l = await LojaAsync(_ana);

        var resposta = await _ana.PostAsJsonAsync(U("/api/estoque/inventario"), Contagem((l.SkuP, 7, 10), (l.SkuM, 5, 5)));

        Assert.True(resposta.StatusCode == HttpStatusCode.OK, await resposta.Content.ReadAsStringAsync());
        var resumo = await CorpoAsync(resposta);
        Assert.Equal((1, 0, 3), (resumo.GetProperty("ajustados").GetInt32(), resumo.GetProperty("pecasAMais").GetInt32(), resumo.GetProperty("pecasAMenos").GetInt32()));
        Assert.Equal(12, await PecasAsync(_ana));
    }

    [Fact]
    public async Task Inventario_com_saldo_que_mudou_nao_ajusta_nada_e_nao_alcanca_outra_empresa()
    {
        var l = await LojaAsync(_ana);

        var desatualizado = await _ana.PostAsJsonAsync(U("/api/estoque/inventario"), Contagem((l.SkuP, 1, 10), (l.SkuM, 1, 4)));
        var deOutra = await _bia.PostAsJsonAsync(U("/api/estoque/inventario"), Contagem((l.SkuP, 1, 10)));

        Assert.Equal(HttpStatusCode.Conflict, desatualizado.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, deOutra.StatusCode);
        Assert.Equal(15, await PecasAsync(_ana));
    }
}
