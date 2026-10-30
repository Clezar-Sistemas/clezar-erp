using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Comum.Numeracao;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Comum;

public class ReferenciaTests
{
    [Fact]
    public void Formata_com_prefixo_e_seis_digitos()
    {
        Assert.Equal("ENC-000002", Referencia.Formatar("ENC", 2));
        Assert.Equal("VEN-123456", Referencia.Formatar("ven", 123456));
        Assert.Equal("CR-1234567", Referencia.Formatar(" cr ", 1234567));
    }

    [Theory]
    [InlineData("2", 2)]
    [InlineData("000002", 2)]
    [InlineData("ENC-000002", 2)]
    [InlineData("enc-2", 2)]
    [InlineData("  ENC-000010  ", 10)]
    public void Aceita_numero_simples_ou_referencia_com_o_prefixo_certo(string texto, long esperado)
    {
        Assert.True(Referencia.TentarInterpretar(texto, "ENC", out var numero));
        Assert.Equal(esperado, numero);
    }

    [Theory]
    [InlineData("VEN-000002")]
    [InlineData("ENC-")]
    [InlineData("ENC-abc")]
    [InlineData("0")]
    [InlineData("-5")]
    [InlineData("")]
    [InlineData(null)]
    [InlineData("1e3")]
    public void Recusa_prefixo_errado_e_entradas_invalidas(string? texto)
    {
        Assert.False(Referencia.TentarInterpretar(texto, "ENC", out _));
    }

    [Fact]
    public void Prefixos_padrao_e_chaves_estaveis()
    {
        Assert.Equal("VEN", TipoDeNumeracao.Venda.PrefixoPadrao());
        Assert.Equal("CP", TipoDeNumeracao.ContaPagar.PrefixoPadrao());
        Assert.Equal("contareceber", TipoDeNumeracao.ContaReceber.Chave());
        Assert.All(Enum.GetValues<TipoDeNumeracao>(), t => Assert.False(string.IsNullOrWhiteSpace(t.PrefixoPadrao())));
    }
}

[Collection(PostgresCollection.Nome)]
public class NumeracaoTests(PostgresFixture postgres)
{
    private async Task<long> NumerarEConfirmarAsync(Guid empresa, TipoDeNumeracao tipo)
    {
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        await using var transacao = await db.Database.BeginTransactionAsync();
        var numero = await new NumeracaoService(db, new TenantFixo(empresa), TimeProvider.System).ProximoNumeroAsync(tipo, CancellationToken.None);
        await transacao.CommitAsync();
        return numero;
    }

    [Fact]
    public async Task Cem_pedidos_simultaneos_recebem_numeros_unicos_e_continuos()
    {
        var empresa = Guid.NewGuid();

        var numeros = await Task.WhenAll(Enumerable.Range(0, 100).Select(_ => Task.Run(() => NumerarEConfirmarAsync(empresa, TipoDeNumeracao.Venda))));

        Assert.Equal(Enumerable.Range(1, 100).Select(i => (long)i), numeros.OrderBy(n => n));
    }

    [Fact]
    public async Task Cada_empresa_e_cada_tipo_tem_a_sua_propria_sequencia()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();

        Assert.Equal(1, await NumerarEConfirmarAsync(a, TipoDeNumeracao.Venda));
        Assert.Equal(2, await NumerarEConfirmarAsync(a, TipoDeNumeracao.Venda));
        Assert.Equal(1, await NumerarEConfirmarAsync(b, TipoDeNumeracao.Venda));
        Assert.Equal(1, await NumerarEConfirmarAsync(a, TipoDeNumeracao.Encomenda));
        Assert.Equal(3, await NumerarEConfirmarAsync(a, TipoDeNumeracao.Venda));
    }

    [Fact]
    public async Task Transacao_desfeita_devolve_o_numero_e_nao_deixa_buraco()
    {
        var empresa = Guid.NewGuid();
        Assert.Equal(1, await NumerarEConfirmarAsync(empresa, TipoDeNumeracao.Ficha));

        await using (var db = postgres.CriarContextoDaEmpresa(empresa))
        await using (var transacao = await db.Database.BeginTransactionAsync())
        {
            var reservado = await new NumeracaoService(db, new TenantFixo(empresa), TimeProvider.System).ProximoNumeroAsync(TipoDeNumeracao.Ficha, CancellationToken.None);
            Assert.Equal(2, reservado);
            await transacao.RollbackAsync();
        }

        Assert.Equal(2, await NumerarEConfirmarAsync(empresa, TipoDeNumeracao.Ficha));
    }

    [Fact]
    public async Task Exige_transacao_e_empresa_na_sessao()
    {
        var empresa = Guid.NewGuid();
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        var servico = new NumeracaoService(db, new TenantFixo(empresa), TimeProvider.System);
        await Assert.ThrowsAsync<InvalidOperationException>(() => servico.ProximoNumeroAsync(TipoDeNumeracao.Venda, CancellationToken.None));

        await using var semEmpresa = postgres.CriarContextoDaEmpresa(null);
        await using var transacao = await semEmpresa.Database.BeginTransactionAsync();
        var semSessao = new NumeracaoService(semEmpresa, new TenantFixo(), TimeProvider.System);
        await Assert.ThrowsAsync<InvalidOperationException>(() => semSessao.ProximoNumeroAsync(TipoDeNumeracao.Venda, CancellationToken.None));
    }

    [Fact]
    public async Task Uma_empresa_nao_enxerga_a_sequencia_da_outra()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        await NumerarEConfirmarAsync(a, TipoDeNumeracao.ContaReceber);

        await using var daB = postgres.CriarContextoDaEmpresa(b);
        await using var daA = postgres.CriarContextoDaEmpresa(a);

        Assert.Empty(await daB.SequenciasNumeracao.ToListAsync());
        Assert.Single(await daA.SequenciasNumeracao.ToListAsync());
    }

    [Fact]
    public async Task Fluxo_completo_numera_e_grava_o_documento_na_mesma_transacao()
    {
        var empresa = Guid.NewGuid();
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        await using var transacao = await db.Database.BeginTransactionAsync();
        var numero = await new NumeracaoService(db, new TenantFixo(empresa), TimeProvider.System).ProximoNumeroAsync(TipoDeNumeracao.Encomenda, CancellationToken.None);
        db.Pedidos.Add(new Pedido { Numero = numero });
        await db.SaveChangesAsync();
        await transacao.CommitAsync();

        await using var leitura = postgres.CriarContextoDaEmpresa(empresa);
        Assert.Equal(numero, (await leitura.Pedidos.SingleAsync()).Numero);
    }

    [Fact]
    public async Task Banco_recusa_numero_repetido_na_mesma_empresa_mas_aceita_em_outra()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        await using (var db = postgres.CriarContextoDaEmpresa(a))
        {
            db.Pedidos.Add(new Pedido { Numero = 7 });
            await db.SaveChangesAsync();
        }

        await using (var repetido = postgres.CriarContextoDaEmpresa(a))
        {
            repetido.Pedidos.Add(new Pedido { Numero = 7 });
            await Assert.ThrowsAsync<DbUpdateException>(() => repetido.SaveChangesAsync());
        }

        await using var outra = postgres.CriarContextoDaEmpresa(b);
        outra.Pedidos.Add(new Pedido { Numero = 7 });
        await outra.SaveChangesAsync();
    }

    [Fact]
    public async Task Convencao_do_modelo_cria_indice_unico_empresa_numero_em_toda_entidade_numerada()
    {
        await using var db = postgres.CriarContextoDaEmpresa(Guid.NewGuid());

        var indice = db.Model.FindEntityType(typeof(Pedido))!.GetIndexes()
            .Single(i => i.Properties.Select(p => p.Name).SequenceEqual(["EmpresaId", "Numero"]));

        Assert.True(indice.IsUnique);
    }
}
