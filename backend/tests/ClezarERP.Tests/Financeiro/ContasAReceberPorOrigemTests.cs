using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Financeiro;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Financeiro;

/// <summary>Contas a receber ligadas a um documento de origem (venda, encomenda, ficha): criar, baixa automática, cancelar e transferir.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ContasAReceberPorOrigemTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private Guid _empresa;
    private Guid _cliente;
    private Guid _conta;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _empresa = await cenario.CriarEmpresaAsync(_admin);
        _ana = await cenario.UsuarioAsync(_admin, _empresa);
        _cliente = await CriarAsync("/api/vendas/clientes", new { nome = "Cliente da venda" });
        _conta = await CriarAsync("/api/financeiro/contas-bancarias", new { nome = "Caixa", tipo = "Caixa", saldoInicial = 0m });
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private async Task<Guid> CriarAsync(string url, object corpo)
    {
        var r = await _ana.PostAsJsonAsync(new Uri(url, UriKind.Relative), corpo);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
    }

    private (ContaReceberService Servico, ClezarERP.Infra.Data.ClezarDbContext Db) NovoServico()
    {
        var db = postgres.CriarContextoDaEmpresa(_empresa);
        return (new ContaReceberService(db, new NumeracaoService(db, new TenantFixo(_empresa), TimeProvider.System), RelogioDoBrasil.Instancia), db);
    }

    private ContaReceberRequest Pedido(decimal valor = 100m, int parcelas = 1) =>
        new(_cliente, null, "Venda de balcão", valor, parcelas, new DateOnly(2026, 11, 16), new DateOnly(2026, 11, 16), null, null, null, null);

    private BaixaRequest Baixa(decimal valor) => new(new DateOnly(2026, 11, 16), valor, 0m, 0m, 0m, null, _conta, null, null);

    private async Task<decimal> SaldoDaContaAsync()
    {
        var saldos = await _ana.GetFromJsonAsync<JsonElement>(new Uri("/api/financeiro/extrato/saldos", UriKind.Relative));
        return saldos.EnumerateArray().Single(s => s.GetProperty("contaBancariaId").GetGuid() == _conta).GetProperty("saldo").GetDecimal();
    }

    [Fact]
    public async Task Criar_de_origem_grava_a_origem_em_todas_as_parcelas()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var venda = Guid.NewGuid();

        var criado = await servico.CriarDeOrigemAsync(Pedido(90m, 3), "Venda", venda, CancellationToken.None);

        Assert.True(criado.Sucesso);
        Assert.Equal(3, criado.Valor!.Count);
        Assert.All(criado.Valor, t => Assert.Equal(("Venda", venda), (t.OrigemTipo, t.OrigemId)));
    }

    [Fact]
    public async Task Baixa_da_origem_nasce_automatica_e_a_manual_nao()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var titulos = (await servico.CriarDeOrigemAsync(Pedido(50m, 2), "Venda", Guid.NewGuid(), CancellationToken.None)).Valor!;

        await servico.BaixarDaOrigemAsync(titulos[0].Id, Baixa(25m), CancellationToken.None);
        await servico.BaixarAsync(titulos[1].Id, Baixa(25m), CancellationToken.None);

        await using var leitura = postgres.CriarContextoDaEmpresa(_empresa);
        Assert.True(await leitura.BaixasDeReceber.SingleAsync(b => b.ContaReceberId == titulos[0].Id) is { Automatica: true });
        Assert.True(await leitura.BaixasDeReceber.SingleAsync(b => b.ContaReceberId == titulos[1].Id) is { Automatica: false });
    }

    [Fact]
    public async Task Cancelar_a_origem_estorna_as_baixas_automaticas_e_cancela_os_titulos()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var venda = Guid.NewGuid();
        var titulo = (await servico.CriarDeOrigemAsync(Pedido(100m), "Venda", venda, CancellationToken.None)).Valor![0];
        await servico.BaixarDaOrigemAsync(titulo.Id, Baixa(100m), CancellationToken.None);
        Assert.Equal(100m, await SaldoDaContaAsync());

        var cancelado = await servico.CancelarDeOrigemAsync("Venda", venda, new DateOnly(2026, 11, 17), "Venda cancelada", CancellationToken.None);

        Assert.True(cancelado.Sucesso);
        Assert.Equal(1, cancelado.Valor);
        Assert.Equal(0m, await SaldoDaContaAsync());
        await using var leitura = postgres.CriarContextoDaEmpresa(_empresa);
        Assert.Equal(StatusDoTitulo.Cancelado, (await leitura.ContasAReceber.SingleAsync(t => t.Id == titulo.Id)).Status);
        var baixa = await leitura.BaixasDeReceber.SingleAsync(b => b.ContaReceberId == titulo.Id);
        Assert.Equal((new DateOnly(2026, 11, 17), "Venda cancelada"), (baixa.EstornadaEm, baixa.MotivoDoEstorno));
    }

    [Fact]
    public async Task Baixa_lancada_depois_a_mao_impede_o_cancelamento_e_nada_muda()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var venda = Guid.NewGuid();
        var titulos = (await servico.CriarDeOrigemAsync(Pedido(100m, 2), "Venda", venda, CancellationToken.None)).Valor!;
        await servico.BaixarDaOrigemAsync(titulos[0].Id, Baixa(50m), CancellationToken.None);
        await servico.BaixarAsync(titulos[1].Id, Baixa(50m), CancellationToken.None);

        var cancelado = await servico.CancelarDeOrigemAsync("Venda", venda, new DateOnly(2026, 11, 17), "Venda cancelada", CancellationToken.None);

        Assert.Equal(FalhaDeTitulo.NaoPermitido, cancelado.Falha);
        Assert.Equal(100m, await SaldoDaContaAsync());
        await using var leitura = postgres.CriarContextoDaEmpresa(_empresa);
        Assert.All(await leitura.ContasAReceber.ToListAsync(), t => Assert.Equal(StatusDoTitulo.Quitado, t.Status));
        Assert.All(await leitura.BaixasDeReceber.ToListAsync(), b => Assert.False(b.Estornada));
    }

    [Fact]
    public async Task Cancelar_a_origem_exige_motivo_e_ignora_o_que_ja_estava_cancelado()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var venda = Guid.NewGuid();
        var titulos = (await servico.CriarDeOrigemAsync(Pedido(60m, 2), "Venda", venda, CancellationToken.None)).Valor!;
        await servico.CancelarAsync(titulos[0].Id, CancellationToken.None);

        var semMotivo = await servico.CancelarDeOrigemAsync("Venda", venda, new DateOnly(2026, 11, 17), " ", CancellationToken.None);
        var cancelado = await servico.CancelarDeOrigemAsync("Venda", venda, new DateOnly(2026, 11, 17), "Venda cancelada", CancellationToken.None);

        Assert.Equal(FalhaDeTitulo.Invalido, semMotivo.Falha);
        Assert.Equal(1, cancelado.Valor);
    }

    [Fact]
    public async Task Transferir_muda_a_origem_e_mantem_as_baixas()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var encomenda = Guid.NewGuid();
        var venda = Guid.NewGuid();
        var titulo = (await servico.CriarDeOrigemAsync(Pedido(80m), "Encomenda", encomenda, CancellationToken.None)).Valor![0];
        await servico.BaixarDaOrigemAsync(titulo.Id, Baixa(30m), CancellationToken.None);

        var transferido = await servico.TransferirOrigemAsync("Encomenda", encomenda, "Venda", venda, null, CancellationToken.None);

        Assert.Equal(1, transferido.Valor);
        await using var leitura = postgres.CriarContextoDaEmpresa(_empresa);
        var atual = await leitura.ContasAReceber.SingleAsync(t => t.Id == titulo.Id);
        Assert.Equal(("Venda", venda, 30m), (atual.OrigemTipo, atual.OrigemId, atual.ValorBaixado));
        Assert.Single(await leitura.BaixasDeReceber.Where(b => b.ContaReceberId == titulo.Id).ToListAsync());
    }

    [Fact]
    public async Task Transferir_so_os_titulos_pedidos_e_nunca_os_cancelados()
    {
        var (servico, db) = NovoServico();
        await using var _ = db;
        var encomenda = Guid.NewGuid();
        var venda = Guid.NewGuid();
        var titulos = (await servico.CriarDeOrigemAsync(Pedido(90m, 3), "Encomenda", encomenda, CancellationToken.None)).Valor!;
        await servico.CancelarAsync(titulos[2].Id, CancellationToken.None);

        var transferido = await servico.TransferirOrigemAsync("Encomenda", encomenda, "Venda", venda, [titulos[0].Id, titulos[2].Id], CancellationToken.None);

        Assert.Equal(1, transferido.Valor);
        await using var leitura = postgres.CriarContextoDaEmpresa(_empresa);
        var origens = await leitura.ContasAReceber.OrderBy(t => t.Parcela).Select(t => t.OrigemTipo).ToListAsync();
        Assert.Equal(["Venda", "Encomenda", "Encomenda"], origens);
    }
}
