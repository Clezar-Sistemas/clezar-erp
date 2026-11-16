using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// A taxa que a operadora cobra de um meio de cartão para uma bandeira e um número de parcelas. Meio de débito só tem 1 parcela;
/// de crédito, de 1 (à vista) em diante. Quando a venda não informa a bandeira, ou não há taxa para ela, vale a de
/// <see cref="BandeiraDeCartao.Qualquer"/>. Só existe linha para o que foi preenchido.
/// </summary>
public sealed class TaxaDeCartao : EntidadeTenant
{
    public Guid MeioDePagamentoId { get; set; }

    public BandeiraDeCartao Bandeira { get; set; }

    public int Parcelas { get; set; } = 1;

    /// <summary>Percentual sobre o valor da venda (2,5 = 2,5%).</summary>
    public decimal TaxaPercentual { get; set; }
}
