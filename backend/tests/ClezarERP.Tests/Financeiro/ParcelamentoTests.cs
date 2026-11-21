using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Financeiro;

namespace ClezarERP.Tests.Financeiro;

/// <summary>Regras puras do financeiro: divisão em centavos, vencimentos, dias úteis e o saldo do título.</summary>
public sealed class ParcelamentoTests
{
    [Fact]
    public void Divide_em_centavos_e_o_resto_vai_para_a_ultima_parcela()
    {
        var parcelas = Parcelamento.Dividir(100m, 3);
        Assert.Equal([33.33m, 33.33m, 33.34m], parcelas);
        Assert.Equal(100m, parcelas.Sum());
    }

    [Theory]
    [InlineData(10.00, 1)]
    [InlineData(0.05, 2)]
    [InlineData(1234.56, 7)]
    [InlineData(999.99, 12)]
    public void A_soma_das_parcelas_e_sempre_o_total(double total, int quantidade) =>
        Assert.Equal((decimal)total, Parcelamento.Dividir((decimal)total, quantidade).Sum());

    [Fact]
    public void Parcelas_mensais_mantem_o_dia_e_passam_o_fim_de_semana_para_segunda()
    {
        // 2026-01-31 é sábado; fevereiro não tem dia 31 (vira 28, que é sábado) e março tem (31 é terça).
        var parcelas = Parcelamento.Mensais(300m, 3, new DateOnly(2026, 1, 30));
        Assert.Equal(new DateOnly(2026, 1, 30), parcelas[0].Vencimento);
        Assert.Equal(new DateOnly(2026, 3, 2), parcelas[1].Vencimento);
        Assert.Equal(new DateOnly(2026, 3, 30), parcelas[2].Vencimento);
    }

    [Fact]
    public void A_primeira_parcela_fica_na_data_escolhida_mesmo_no_fim_de_semana()
    {
        var sabado = new DateOnly(2026, 11, 14);
        Assert.Equal(sabado, Parcelamento.Mensais(100m, 2, sabado)[0].Vencimento);
    }

    [Fact]
    public void Condicao_30_60_90_conta_dias_corridos_a_partir_da_data()
    {
        var parcelas = Parcelamento.PorIntervalo(900m, 3, new DateOnly(2026, 11, 2), 30, 30);
        Assert.Equal([new DateOnly(2026, 12, 2), new DateOnly(2027, 1, 1), new DateOnly(2027, 2, 1)], parcelas.Select(p => p.Vencimento));
        Assert.Equal([300m, 300m, 300m], parcelas.Select(p => p.Valor));
    }

    [Fact]
    public void Soma_dias_uteis_pulando_sabado_e_domingo()
    {
        var sexta = new DateOnly(2026, 11, 13);
        Assert.Equal(sexta, DiasUteis.Somar(sexta, 0));
        Assert.Equal(new DateOnly(2026, 11, 16), DiasUteis.Somar(sexta, 1));
        Assert.Equal(new DateOnly(2026, 11, 18), DiasUteis.Somar(sexta, 3));
    }

    [Fact]
    public void Baixa_parcial_deixa_o_titulo_parcial_e_a_total_quita()
    {
        var titulo = new ContaPagar { Valor = 100m, Vencimento = new DateOnly(2026, 11, 20) };

        titulo.AbaterSaldo(40m);
        Assert.Equal(StatusDoTitulo.Parcial, titulo.Status);
        Assert.Equal(60m, titulo.Saldo);
        Assert.False(titulo.PodeCancelar);

        titulo.AbaterSaldo(60m);
        Assert.Equal(StatusDoTitulo.Quitado, titulo.Status);
        Assert.Throws<InvalidOperationException>(() => titulo.AbaterSaldo(1m));
    }

    [Fact]
    public void Baixa_nao_passa_do_saldo_e_titulo_com_baixa_nao_cancela()
    {
        var titulo = new ContaReceber { Valor = 50m };
        Assert.Throws<ArgumentOutOfRangeException>(() => titulo.AbaterSaldo(50.01m));

        titulo.AbaterSaldo(10m);
        Assert.Throws<InvalidOperationException>(titulo.Cancelar);
    }

    [Fact]
    public void Atrasado_so_vale_para_titulo_em_aberto_ou_parcial_vencido()
    {
        var hoje = new DateOnly(2026, 11, 16);
        var titulo = new ContaReceber { Valor = 10m, Vencimento = new DateOnly(2026, 11, 15) };
        Assert.True(titulo.EstaAtrasado(hoje));
        Assert.False(titulo.EstaAtrasado(new DateOnly(2026, 11, 15)));

        titulo.AbaterSaldo(10m);
        Assert.False(titulo.EstaAtrasado(hoje));
    }

    [Fact]
    public void O_dinheiro_da_baixa_soma_juros_e_multa_e_tira_desconto_e_taxa()
    {
        var pagar = new BaixaDePagar { Valor = 100m, Juros = 2m, Multa = 1m, Desconto = 3m };
        Assert.Equal(100m, pagar.ValorMovimentado);

        var receber = new BaixaDeReceber { Valor = 100m, Taxa = 3.2m };
        Assert.Equal(96.8m, receber.ValorMovimentado);
    }
}
