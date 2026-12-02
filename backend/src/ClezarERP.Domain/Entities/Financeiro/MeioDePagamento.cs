using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>Quem arca com a taxa que a operadora cobra.</summary>
public enum QuemPagaATaxa
{
    /// <summary>A empresa assume: o cliente paga o preço, e o líquido que cai é menor.</summary>
    Empresa,

    /// <summary>O cliente paga a taxa a mais. O efeito na venda e na nota é tratado em Vendas.</summary>
    Cliente,
}

public enum ModoDeRecebimento
{
    /// <summary>A venda toda cai de uma vez, no prazo (antecipação automática da operadora).</summary>
    TudoJunto,

    /// <summary>Cada parcela cai uma vez por mês, a partir do prazo.</summary>
    ParcelaAParcela,
}

/// <summary>
/// Um meio de pagamento que a empresa aceita, e como o dinheiro dele chega: "Dinheiro", "PIX Itaú", "Crédito Stone", "Vale-presente".
/// É cadastro da empresa, que cria quantos precisar. O <see cref="Tipo"/> é o que a nota fiscal pede (lista fechada) e decide o que o
/// meio pode ter: só crédito e boleto aceitam parcelas, e só cartão tem tabela de taxas. O resto são parâmetros de como o dinheiro
/// chega: se aguarda conciliação com o banco, em que conta cai e em quantos dias úteis. É configuração: muda quando o contrato com a
/// operadora muda, e as vendas já feitas guardam o que valia no dia. Quem vende não cadastra "forma": escolhe o meio, as parcelas e
/// a bandeira na hora. O nome é único por empresa; com histórico não é excluído: é desativado.
/// </summary>
public sealed class MeioDePagamento : CadastroComNome
{
    public MetodoDePagamento Tipo { get; set; }

    public bool AceitaParcelas { get; set; }

    public QuemPagaATaxa QuemPagaATaxa { get; set; } = QuemPagaATaxa.Empresa;

    /// <summary>O dinheiro só vale depois de conferido com o extrato do banco (cartão, boleto).</summary>
    public bool AguardaConciliacao { get; set; }

    /// <summary>A conta em que o dinheiro cai (a contraparte do lançamento).</summary>
    public Guid? ContaBancariaId { get; set; }

    public ContaBancaria? ContaBancaria { get; set; }

    /// <summary>Dias úteis até o dinheiro cair. Zero é na hora.</summary>
    public int PrazoEmDiasUteis { get; set; }

    /// <summary>Só vale quando o meio aceita parcelas.</summary>
    public ModoDeRecebimento Modo { get; set; } = ModoDeRecebimento.TudoJunto;

    /// <summary>
    /// Quem paga o cartão (Stone, Cielo...). Com ela, o crédito que a operadora antecipa gera as parcelas do cliente e as substitui por um
    /// título devido por ela. Sem ela, vira um título só, como antes.
    /// </summary>
    public Guid? OperadoraId { get; set; }

    public Operadora? Operadora { get; set; }

    /// <summary>Só o cartão tem taxas.</summary>
    public List<TaxaDeCartao> Taxas { get; set; } = [];
}
