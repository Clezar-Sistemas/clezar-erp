using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Um recebimento ou pagamento (total ou parcial) de um título: <see cref="BaixaDeReceber"/> e <see cref="BaixaDePagar"/>, cada uma
/// com a sua tabela. É histórico: não se edita nem se apaga (para desfazer, estorna-se: ver <see cref="EstornadaEm"/>). <see cref="Valor"/> é o quanto abate do título; juros, multa e
/// desconto mexem só no dinheiro que de fato se move (<see cref="ValorMovimentado"/>).
/// </summary>
public abstract class Baixa : EntidadeTenant
{
    public DateOnly Data { get; set; }

    public decimal Valor { get; set; }

    public decimal Juros { get; set; }

    public decimal Multa { get; set; }

    public decimal Desconto { get; set; }

    /// <summary>A conta (ou o caixa) em que o dinheiro entrou ou de onde saiu.</summary>
    public Guid ContaBancariaId { get; set; }

    public ContaBancaria ContaBancaria { get; set; } = null!;

    public Guid? MeioDePagamentoId { get; set; }

    public MeioDePagamento? MeioDePagamento { get; set; }

    public string? Observacao { get; set; }

    /// <summary>Nasceu junto com o documento de origem (dinheiro e PIX da venda): cancelar o documento a estorna sozinho. As baixas lançadas depois, à mão ou pela conciliação, não são automáticas.</summary>
    public bool Automatica { get; set; }

    /// <summary>Quando a baixa foi estornada. A baixa continua no histórico, mas deixa de abater o título (o extrato ganha o lançamento contrário).</summary>
    public DateOnly? EstornadaEm { get; set; }

    public string? MotivoDoEstorno { get; set; }

    public bool Estornada => EstornadaEm is not null;

    /// <summary>O dinheiro que de fato entra ou sai da conta, sempre positivo.</summary>
    public virtual decimal ValorMovimentado => Valor + Juros + Multa - Desconto;
}

public sealed class BaixaDeReceber : Baixa
{
    public Guid ContaReceberId { get; set; }

    public ContaReceber ContaReceber { get; set; } = null!;

    /// <summary>O que a operadora do cartão reteve nesta baixa. Sai do que entra na conta.</summary>
    public decimal Taxa { get; set; }

    /// <summary>
    /// O que se devolveu a quem pagou a mais em dinheiro. O <see cref="Baixa.Valor"/> é o líquido (o que abate o título e entra no caixa):
    /// o entregue foi o movimentado mais este troco.
    /// </summary>
    public decimal Troco { get; set; }

    public override decimal ValorMovimentado => base.ValorMovimentado - Taxa;
}

public sealed class BaixaDePagar : Baixa
{
    public Guid ContaPagarId { get; set; }

    public ContaPagar ContaPagar { get; set; } = null!;
}
