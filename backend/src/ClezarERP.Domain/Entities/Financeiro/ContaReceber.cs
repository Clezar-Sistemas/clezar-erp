using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Dinheiro que a empresa tem a receber de um cliente ou de um revendedor (um dos dois). Quando vem de cartão, guarda uma cópia da
/// taxa do dia: mudar o contrato com a operadora depois não altera o que já foi vendido.
/// </summary>
public sealed class ContaReceber : Titulo
{
    public Guid? ClienteId { get; set; }

    public Cliente? Cliente { get; set; }

    public Guid? RevendedorId { get; set; }

    public Revendedor? Revendedor { get; set; }

    /// <summary>
    /// A operadora que deve, quando o título é o que substitui as parcelas do cliente numa venda no cartão antecipada (ou foi lançado para ela
    /// numa substituição). Quem deve é um só: cliente, revendedor ou operadora.
    /// </summary>
    public Guid? OperadoraId { get; set; }

    public Operadora? Operadora { get; set; }

    /// <summary>A substituição que trocou este título por outros (preenchida só quando ele está <see cref="StatusDoTitulo.Substituido"/>).</summary>
    public Guid? SubstituicaoId { get; set; }

    public Substituicao? Substituicao { get; set; }

    /// <summary>A substituição que gerou este título.</summary>
    public Guid? SubstituicaoDeOrigemId { get; set; }

    public Substituicao? SubstituicaoDeOrigem { get; set; }

    public Guid? MeioDePagamentoId { get; set; }

    public MeioDePagamento? MeioDePagamento { get; set; }

    public BandeiraDeCartao? Bandeira { get; set; }

    /// <summary>Em quantas vezes o cliente pagou no cartão. O título pode ser um só (a operadora antecipa) ou uma parcela por mês.</summary>
    public int? ParcelasNoCartao { get; set; }

    /// <summary>Cópia da taxa do cartão no dia da venda (percentual sobre o valor do título).</summary>
    public decimal? TaxaPercentual { get; set; }

    /// <summary>O que deve cair na conta depois da taxa: <see cref="Titulo.Valor"/> menos a taxa.</summary>
    public decimal? ValorLiquidoPrevisto { get; set; }

    /// <summary>
    /// A taxa do cartão foi repassada ao cliente: o título vale o valor da venda mais a taxa (<see cref="Titulo.Valor"/> é o que o cliente passou
    /// no cartão), de modo que o líquido previsto é o valor da venda.
    /// </summary>
    public bool TaxaRepassadaAoCliente { get; set; }

    public List<BaixaDeReceber> Baixas { get; set; } = [];

    public override NaturezaFinanceira Natureza => NaturezaFinanceira.Receita;
}
