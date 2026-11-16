using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Compras;

/// <summary>
/// A condição do pagamento: à vista, 3x, 30/60/90 dias. O método (dinheiro, PIX, cartão...) é outro assunto e se escolhe junto
/// na hora de pagar. "30/60/90" = 3 parcelas, a primeira em 30 dias e as demais a cada 30. À vista = 1 parcela em 0 dia.
/// </summary>
public sealed class CondicaoDePagamento : CadastroComNome
{
    public int NumeroDeParcelas { get; set; } = 1;

    /// <summary>Dias entre a data da operação e o vencimento da primeira parcela. Zero é à vista.</summary>
    public int PrimeiroVencimentoEmDias { get; set; }

    /// <summary>Dias entre uma parcela e a seguinte. Só vale com mais de uma parcela.</summary>
    public int IntervaloEmDias { get; set; }
}
