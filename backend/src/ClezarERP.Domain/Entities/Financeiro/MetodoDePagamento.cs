namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// O tipo do meio de pagamento. Lista fixa no código, na mesma classificação da nota fiscal (campo <c>tPag</c> da NF-e), para a
/// emissão fiscal ler o que já está gravado. Cada tipo tem comportamento próprio (ver <see cref="MetodoDePagamentoExtensoes"/>).
/// O <see cref="MeioDePagamento"/> da empresa tem um destes tipos.
/// </summary>
public enum MetodoDePagamento
{
    Dinheiro,
    CartaoDeCredito,
    CartaoDeDebito,
    Boleto,
    Pix,
    Transferencia,
    Outros,
}

public static class MetodoDePagamentoExtensoes
{
    /// <summary>Dinheiro e PIX entram na hora; os demais aguardam conciliação com o banco.</summary>
    public static bool RecebimentoImediato(this MetodoDePagamento metodo) => metodo is MetodoDePagamento.Dinheiro or MetodoDePagamento.Pix;

    public static bool EhCartao(this MetodoDePagamento metodo) => metodo is MetodoDePagamento.CartaoDeCredito or MetodoDePagamento.CartaoDeDebito;

    /// <summary>Só crédito e boleto podem ser parcelados. Dinheiro, PIX, débito e os demais são sempre à vista.</summary>
    public static bool PodeSerParcelado(this MetodoDePagamento metodo) => metodo is MetodoDePagamento.CartaoDeCredito or MetodoDePagamento.Boleto;

    /// <summary>Só cartão (débito ou crédito) tem tabela de taxas por bandeira e parcelas.</summary>
    public static bool TemTabelaDeTaxas(this MetodoDePagamento metodo) => metodo.EhCartao();

    /// <summary>Os parâmetros de um meio novo do tipo: se aceita parcelas, se aguarda conciliação e o prazo em dias úteis.</summary>
    public static PadraoDoMeio Padrao(this MetodoDePagamento metodo) => metodo switch
    {
        MetodoDePagamento.CartaoDeCredito or MetodoDePagamento.Boleto => new(true, true, 1),
        MetodoDePagamento.CartaoDeDebito => new(false, true, 1),
        _ => new(false, false, 0),
    };

    /// <summary>Código do meio de pagamento na NF-e (<c>tPag</c>).</summary>
    public static string CodigoNfe(this MetodoDePagamento metodo) => metodo switch
    {
        MetodoDePagamento.Dinheiro => "01",
        MetodoDePagamento.CartaoDeCredito => "03",
        MetodoDePagamento.CartaoDeDebito => "04",
        MetodoDePagamento.Boleto => "15",
        MetodoDePagamento.Pix => "17",
        MetodoDePagamento.Transferencia => "18",
        MetodoDePagamento.Outros => "99",
        _ => throw new ArgumentOutOfRangeException(nameof(metodo)),
    };
}

/// <summary>Parâmetros de partida de um meio: se aceita parcelas, se aguarda conciliação e o prazo em dias úteis.</summary>
public sealed record PadraoDoMeio(bool AceitaParcelas, bool AguardaConciliacao, int PrazoEmDiasUteis);
