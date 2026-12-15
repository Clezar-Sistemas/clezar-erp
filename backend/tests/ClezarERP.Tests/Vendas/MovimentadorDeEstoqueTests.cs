using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Encomendas;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Vendas;

/// <summary>O lote de estoque dos documentos (venda, ficha...): atomicidade, política de saldo negativo, origem e isolamento.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class MovimentadorDeEstoqueTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;
    private Guid _empresaA;
    private Guid _empresaB;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _empresaA = await cenario.CriarEmpresaAsync(_admin);
        _empresaB = await cenario.CriarEmpresaAsync(_admin);
        _ana = await cenario.UsuarioAsync(_admin, _empresaA);
        _bia = await cenario.UsuarioAsync(_admin, _empresaB);
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<Guid> CriarIdAsync(HttpClient c, string url, object dados)
    {
        var r = await c.PostAsJsonAsync(U(url), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    /// <summary>Um produto de grade P e M, com o estoque inicial dado; devolve o SKU do P e o do M.</summary>
    private static async Task<(Guid P, Guid M)> ProdutoAsync(HttpClient c, string referencia, int estoqueP, int estoqueM)
    {
        var marca = await CriarIdAsync(c, "/api/estoque/marcas", new { nome = "Marca" + referencia });
        var grade = await CriarIdAsync(c, "/api/estoque/grades", new { nome = "Grade" + referencia, tamanhos = new[] { new { id = (Guid?)null, nome = "P" }, new { id = (Guid?)null, nome = "M" } } });
        var r = await c.PostAsJsonAsync(U("/api/estoque/produtos"), new
        {
            referencia,
            nome = "Pijama",
            marcaId = marca,
            fechado = false,
            gradeId = grade,
            precoVarejo = 10m,
            precoAtacado = 8m,
            estoqueInicial = new[] { new { tamanho = "P", quantidade = estoqueP }, new { tamanho = "M", quantidade = estoqueM } },
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var skus = (await CorpoAsync(r)).GetProperty("skus").EnumerateArray().ToDictionary(s => s.GetProperty("tamanho").GetString()!, s => s.GetProperty("id").GetGuid());
        return (skus["P"], skus["M"]);
    }

    private async Task<int> SaldoAsync(Guid sku)
    {
        await using var db = postgres.CriarContextoDaEmpresa(_empresaA);
        return await db.Saldos.Where(s => s.SkuId == sku).Select(s => s.Quantidade).SingleOrDefaultAsync();
    }

    private async Task<ResultadoDoLote> AplicarAsync(IReadOnlyList<MovimentoDeSku> movimentos, Guid origem, bool permitirNegativo = false, bool confirmar = true)
    {
        await using var db = postgres.CriarContextoDaEmpresa(_empresaA);
        await using var transacao = await db.Database.BeginTransactionAsync();
        var resultado = await new MovimentadorDeEstoque(db, new ReservasDasEncomendas(db)).AplicarAsync(movimentos, "Venda", origem, "Venda de balcão", permitirNegativo ? ExigenciaDeSaldo.Nenhuma : ExigenciaDeSaldo.Disponivel, CancellationToken.None);
        if (resultado.Sucesso && confirmar)
        {
            await transacao.CommitAsync();
        }

        return resultado;
    }

    [Fact]
    public async Task Saida_tira_do_saldo_e_a_movimentacao_guarda_a_origem()
    {
        var (p, _) = await ProdutoAsync(_ana, "L1", 10, 5);
        var venda = Guid.NewGuid();

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, 4)], venda);

        Assert.True(resultado.Sucesso);
        Assert.Equal(6, await SaldoAsync(p));
        await using var db = postgres.CriarContextoDaEmpresa(_empresaA);
        var movimento = await db.Movimentacoes.SingleAsync(m => m.OrigemId == venda);
        Assert.Equal(("Venda", TipoDeMovimentacao.Saida, -4, 6), (movimento.OrigemTipo, movimento.Tipo, movimento.Quantidade, movimento.SaldoApos));
    }

    [Fact]
    public async Task Devolucao_e_entrada_somam_ao_saldo()
    {
        var (p, m) = await ProdutoAsync(_ana, "L2", 1, 1);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Devolucao, 3), new(m, TipoDeMovimentacao.Entrada, 2)], Guid.NewGuid());

        Assert.True(resultado.Sucesso);
        Assert.Equal(4, await SaldoAsync(p));
        Assert.Equal(3, await SaldoAsync(m));
    }

    [Fact]
    public async Task Sem_saldo_e_sem_permissao_recusa_e_nao_aplica_nada()
    {
        var (p, m) = await ProdutoAsync(_ana, "L3", 10, 2);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, 3), new(m, TipoDeMovimentacao.Saida, 5)], Guid.NewGuid());

        Assert.Equal(FalhaDeLote.SaldoInsuficiente, resultado.Falha);
        var semSaldo = Assert.Single(resultado.SemSaldo);
        Assert.Equal((m, 2, 5), (semSaldo.SkuId, semSaldo.Disponivel, semSaldo.Pedido));
        Assert.Equal(10, await SaldoAsync(p));
        Assert.Equal(2, await SaldoAsync(m));
    }

    [Fact]
    public async Task O_mesmo_sku_em_duas_linhas_conta_pelo_total()
    {
        var (p, _) = await ProdutoAsync(_ana, "L4", 5, 0);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, 3), new(p, TipoDeMovimentacao.Saida, 3)], Guid.NewGuid());

        Assert.Equal(FalhaDeLote.SaldoInsuficiente, resultado.Falha);
        Assert.Equal(6, Assert.Single(resultado.SemSaldo).Pedido);
        Assert.Equal(5, await SaldoAsync(p));
    }

    [Fact]
    public async Task Com_a_politica_da_empresa_o_saldo_pode_ficar_negativo()
    {
        var (p, _) = await ProdutoAsync(_ana, "L5", 2, 0);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, 5)], Guid.NewGuid(), permitirNegativo: true);

        Assert.True(resultado.Sucesso);
        Assert.Equal(-3, await SaldoAsync(p));
    }

    [Fact]
    public async Task Transacao_desfeita_desfaz_o_lote()
    {
        var (p, _) = await ProdutoAsync(_ana, "L6", 8, 0);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, 3)], Guid.NewGuid(), confirmar: false);

        Assert.True(resultado.Sucesso);
        Assert.Equal(8, await SaldoAsync(p));
    }

    [Fact]
    public async Task Sku_inexistente_ou_de_outra_empresa_e_invalido()
    {
        var (daBia, _) = await ProdutoAsync(_bia, "L7", 5, 5);

        var inexistente = await AplicarAsync([new(Guid.NewGuid(), TipoDeMovimentacao.Saida, 1)], Guid.NewGuid());
        var deOutraEmpresa = await AplicarAsync([new(daBia, TipoDeMovimentacao.Saida, 1)], Guid.NewGuid());

        Assert.Equal(FalhaDeLote.SkuInvalido, inexistente.Falha);
        Assert.Equal(FalhaDeLote.SkuInvalido, deOutraEmpresa.Falha);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-2)]
    public async Task Quantidade_que_nao_e_positiva_e_invalida(int quantidade)
    {
        var (p, _) = await ProdutoAsync(_ana, $"L8{quantidade}", 5, 5);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Saida, quantidade)], Guid.NewGuid());

        Assert.Equal(FalhaDeLote.SkuInvalido, resultado.Falha);
    }

    [Fact]
    public async Task Ajuste_nao_vale_no_lote()
    {
        var (p, _) = await ProdutoAsync(_ana, "L9", 5, 5);

        var resultado = await AplicarAsync([new(p, TipoDeMovimentacao.Ajuste, 1)], Guid.NewGuid());

        Assert.Equal(FalhaDeLote.SkuInvalido, resultado.Falha);
    }

    [Fact]
    public async Task Sem_transacao_do_chamador_nao_aplica()
    {
        var (p, _) = await ProdutoAsync(_ana, "L10", 5, 5);
        await using var db = postgres.CriarContextoDaEmpresa(_empresaA);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new MovimentadorDeEstoque(db, new ReservasDasEncomendas(db)).AplicarAsync([new(p, TipoDeMovimentacao.Saida, 1)], "Venda", Guid.NewGuid(), null, ExigenciaDeSaldo.Disponivel, CancellationToken.None));
    }

    [Fact]
    public async Task Quem_exige_peca_livre_faz_fila_e_a_segunda_ja_ve_o_saldo_novo()
    {
        var (p, _) = await ProdutoAsync(_ana, "L12", 10, 0);

        await using var dbA = postgres.CriarContextoDaEmpresa(_empresaA);
        await using var transacaoA = await dbA.Database.BeginTransactionAsync();
        var primeira = await new MovimentadorDeEstoque(dbA, new ReservasDasEncomendas(dbA)).AplicarAsync([new(p, TipoDeMovimentacao.Saida, 6)], "Venda", Guid.NewGuid(), null, ExigenciaDeSaldo.Disponivel, CancellationToken.None);
        Assert.True(primeira.Sucesso);

        var segunda = Task.Run(async () =>
        {
            await using var dbB = postgres.CriarContextoDaEmpresa(_empresaA);
            await using var transacaoB = await dbB.Database.BeginTransactionAsync();
            return await new MovimentadorDeEstoque(dbB, new ReservasDasEncomendas(dbB)).AplicarAsync([new(p, TipoDeMovimentacao.Saida, 6)], "Venda", Guid.NewGuid(), null, ExigenciaDeSaldo.Disponivel, CancellationToken.None);
        });
        await Task.Delay(1000);
        Assert.False(segunda.IsCompleted);
        await transacaoA.CommitAsync();

        var resultado = await segunda;
        Assert.Equal(FalhaDeLote.SaldoInsuficiente, resultado.Falha);
        Assert.Equal(4, await SaldoAsync(p));
    }

    [Fact]
    public async Task Duas_vendas_ao_mesmo_tempo_no_mesmo_sku_nao_se_atropelam()
    {
        var (p, _) = await ProdutoAsync(_ana, "L11", 10, 0);

        await using var dbA = postgres.CriarContextoDaEmpresa(_empresaA);
        await using var transacaoA = await dbA.Database.BeginTransactionAsync();
        var primeira = await new MovimentadorDeEstoque(dbA, new ReservasDasEncomendas(dbA)).AplicarAsync([new(p, TipoDeMovimentacao.Saida, 6)], "Venda", Guid.NewGuid(), null, ExigenciaDeSaldo.Fisico, CancellationToken.None);
        Assert.True(primeira.Sucesso);

        // A segunda leu o saldo 10 antes de a primeira confirmar; ao gravar, o saldo já mudou.
        var segunda = Task.Run(async () =>
        {
            await using var dbB = postgres.CriarContextoDaEmpresa(_empresaA);
            await using var transacaoB = await dbB.Database.BeginTransactionAsync();
            return await new MovimentadorDeEstoque(dbB, new ReservasDasEncomendas(dbB)).AplicarAsync([new(p, TipoDeMovimentacao.Saida, 6)], "Venda", Guid.NewGuid(), null, ExigenciaDeSaldo.Fisico, CancellationToken.None);
        });
        await Task.Delay(1000);
        await transacaoA.CommitAsync();

        var resultado = await segunda;
        Assert.Equal(FalhaDeLote.Conflito, resultado.Falha);
        Assert.Equal(4, await SaldoAsync(p));
    }
}
