using System.Text;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.CargaInicial;

/// <summary>A carga inicial traz o que está em aberto do controle antigo, tudo ou nada.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class CargaInicialTests(PostgresFixture postgres) : IAsyncLifetime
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
        var marca = await CriarAsync(c, "/api/marcas", new { nome = Nome("Marca") });
        var grade = await CriarAsync(c, "/api/grades", new { nome = Nome("Grade"), tamanhos = new[] { new { id = (Guid?)null, nome = "P" }, new { id = (Guid?)null, nome = "M" } } });
        var produto = await c.PostAsJsonAsync(U("/api/produtos"), new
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

        var conta = await CriarAsync(c, "/api/contas-bancarias", new { nome = Nome("Caixa"), tipo = "Caixa", saldoInicial = 0m });
        var dinheiro = await CriarAsync(c, "/api/meios-de-pagamento", new { nome = Nome("Dinheiro"), tipo = "Dinheiro", aceitaParcelas = false, quemPagaATaxa = "Empresa", aguardaConciliacao = false, contaBancariaId = conta, prazoEmDiasUteis = 0, modo = "TudoJunto", taxas = Array.Empty<object>() });
        var credito = await CriarAsync(c, "/api/meios-de-pagamento", new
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
        var cliente = await CriarAsync(c, "/api/clientes", new { nome = Nome("Cliente") });
        return new Loja(skus["P"], skus["M"], conta, dinheiro, credito, cliente, referencia);
    }

    private static Task<HttpResponseMessage> CarregarAsync(HttpClient c, string tipo, string csv, bool apenasValidar = false) =>
        c.PostAsJsonAsync(U("/api/carga-inicial"), new { tipo, nomeDoArquivo = "carga.csv", dadosBase64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(csv)), apenasValidar });

    private static async Task<(int Importados, bool Aplicada, int Erros)> ResumoAsync(HttpResponseMessage resposta)
    {
        Assert.True(resposta.StatusCode == HttpStatusCode.OK, await resposta.Content.ReadAsStringAsync());
        var corpo = await CorpoAsync(resposta);
        return (corpo.GetProperty("importados").GetInt32(), corpo.GetProperty("aplicada").GetBoolean(), corpo.GetProperty("erros").GetArrayLength());
    }

    private static async Task<int> TotalAsync(HttpClient c, string rota) => (await CorpoAsync(await c.GetAsync(U(rota)))).GetProperty("total").GetInt32();

    [Fact]
    public async Task Pessoas_e_contas_so_gravam_quando_todas_as_linhas_valem()
    {
        var nome = Nome("Antiga");

        Assert.Equal((1, false, 0), await ResumoAsync(await CarregarAsync(_ana, "Clientes", $"nome;cidade\n{nome};Brusque\n", apenasValidar: true)));
        Assert.Equal(0, await TotalAsync(_ana, $"/api/clientes?busca={nome}"));
        Assert.Equal((1, true, 0), await ResumoAsync(await CarregarAsync(_ana, "Clientes", $"nome;cidade\n{nome};Brusque\n")));
        Assert.Equal((0, false, 1), await ResumoAsync(await CarregarAsync(_ana, "Clientes", $"nome\n{nome}\n")));

        var comErro = $"cliente;descricao;valor;vencimento\n{nome};Saldo antigo;120,50;10/01/2027\nNinguém;Outro;10;10/01/2027\n";
        Assert.Equal((1, false, 1), await ResumoAsync(await CarregarAsync(_ana, "ContasAReceber", comErro)));
        Assert.Equal(0, await TotalAsync(_ana, "/api/contas-a-receber"));
        Assert.Equal((1, true, 0), await ResumoAsync(await CarregarAsync(_ana, "ContasAReceber", $"cliente;descrição;valor;vencimento\n{nome};Saldo antigo;1.120,50;2027-01-10\n")));
        Assert.Equal(1, await TotalAsync(_ana, "/api/contas-a-receber"));

        Assert.Equal(HttpStatusCode.BadRequest, (await CarregarAsync(_ana, "Clientes", "nome;coluna_errada\nX;Y\n")).StatusCode);
    }

    [Fact]
    public async Task Ficha_e_encomenda_abertas_entram_sem_mexer_no_saldo_contado()
    {
        var l = await LojaAsync(_ana);
        var pecas = (await CorpoAsync(await _ana.GetAsync(U("/api/estoque/posicao")))).GetProperty("pecas").GetInt32();
        var referencia = (await CorpoAsync(await _ana.GetAsync(U("/api/estoque/saldos")))).GetProperty("itens")[0];
        var (codigo, tamanho) = (referencia.GetProperty("referencia").GetString(), referencia.GetProperty("tamanhos")[0].GetProperty("tamanho").GetString());
        var (revendedor, cliente) = (Nome("Rosa"), Nome("Lia"));
        await CarregarAsync(_ana, "Revendedores", $"nome;comissao\n{revendedor};20\n");
        await CarregarAsync(_ana, "Clientes", $"nome\n{cliente}\n");

        var ficha = $"revendedor;data_envio;referencia;tamanho;quantidade\n{revendedor};01/11/2026;{codigo};{tamanho};4\n";
        var encomenda = $"cliente;data_pedido;previsao;referencia;tamanho;quantidade;preco\n{cliente};01/11/2026;20/01/2027;{codigo};{tamanho};2;50\n";
        Assert.Equal((1, true, 0), await ResumoAsync(await CarregarAsync(_ana, "Fichas", ficha)));
        Assert.Equal((1, true, 0), await ResumoAsync(await CarregarAsync(_ana, "Encomendas", encomenda)));

        Assert.Equal(1, await TotalAsync(_ana, "/api/fichas"));
        Assert.Equal(1, await TotalAsync(_ana, "/api/encomendas"));
        Assert.Equal(pecas, (await CorpoAsync(await _ana.GetAsync(U("/api/estoque/posicao")))).GetProperty("pecas").GetInt32());
        Assert.Equal(0, await TotalAsync(_bia, "/api/fichas"));
        Assert.NotEqual(Guid.Empty, l.SkuP);
    }
}
