using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

public enum StatusDoTitulo
{
    Aberto,
    Parcial,
    Quitado,
    Cancelado,

    /// <summary>Trocado por outros títulos (ver <see cref="Substituicao"/>): não é devido nem mexe no caixa; o que vale é o título novo.</summary>
    Substituido,
}

/// <summary>
/// Dinheiro a receber ou a pagar, numa data: <see cref="ContaReceber"/> e <see cref="ContaPagar"/>. A base não vira tabela: cada filho
/// tem a sua, com numeração própria, e a lógica comum (saldo, baixa e cancelamento) fica aqui. Um parcelamento são vários títulos,
/// um por parcela. "Atrasado" não é gravado: sai da comparação do vencimento com o dia de hoje (ver <see cref="EstaAtrasado"/>).
/// </summary>
public abstract class Titulo : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }

    public string Descricao { get; set; } = "";

    public int Parcela { get; set; } = 1;

    public int TotalDeParcelas { get; set; } = 1;

    public DateOnly Vencimento { get; set; }

    public decimal Valor { get; set; }

    /// <summary>Quanto do <see cref="Valor"/> já foi abatido pelas baixas (sem juros, multa nem desconto).</summary>
    public decimal ValorBaixado { get; private set; }

    public StatusDoTitulo Status { get; private set; } = StatusDoTitulo.Aberto;

    public Guid? CategoriaFinanceiraId { get; set; }

    public CategoriaFinanceira? CategoriaFinanceira { get; set; }

    /// <summary>De onde veio o título (venda, ficha, compra...), em tipo e id. Vazio quando foi lançado à mão.</summary>
    public string? OrigemTipo { get; set; }

    public Guid? OrigemId { get; set; }

    public string? Observacao { get; set; }

    /// <summary>A natureza que a categoria precisa ter: a receber é receita, a pagar é despesa.</summary>
    public abstract NaturezaFinanceira Natureza { get; }

    public decimal Saldo => Valor - ValorBaixado;

    public bool EstaAtrasado(DateOnly hoje) => Status is StatusDoTitulo.Aberto or StatusDoTitulo.Parcial && Vencimento < hoje;

    /// <summary>Título sem nenhuma baixa e ainda aberto. Quem já recebeu ou pagou algo não se cancela.</summary>
    public bool PodeCancelar => Status == StatusDoTitulo.Aberto && ValorBaixado == 0;

    /// <summary>Abate o valor do saldo e acerta o status (parcial ou quitado). O valor não passa do saldo.</summary>
    public void AbaterSaldo(decimal valor)
    {
        if (Status is StatusDoTitulo.Quitado or StatusDoTitulo.Cancelado)
        {
            throw new InvalidOperationException("O título não aceita mais baixa.");
        }

        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(valor, 0m);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(valor, Saldo);

        ValorBaixado += valor;
        Status = Saldo == 0 ? StatusDoTitulo.Quitado : StatusDoTitulo.Parcial;
    }

    /// <summary>Devolve ao saldo o valor de uma baixa estornada e acerta o status (volta a aberto se não sobrou nenhuma baixa).</summary>
    public void DesfazerAbatimento(decimal valor)
    {
        if (Status == StatusDoTitulo.Cancelado)
        {
            throw new InvalidOperationException("O título está cancelado.");
        }

        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(valor, 0m);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(valor, ValorBaixado);

        ValorBaixado -= valor;
        Status = ValorBaixado == 0 ? StatusDoTitulo.Aberto : StatusDoTitulo.Parcial;
    }

    /// <summary>Título aberto ou parcial que pode ser trocado por outros: o saldo passa para os novos.</summary>
    public bool PodeSubstituir => Status is StatusDoTitulo.Aberto or StatusDoTitulo.Parcial;

    /// <summary>Marca o título como trocado por outros. O que já foi baixado continua baixado; o saldo é que passa para os novos.</summary>
    public void Substituir()
    {
        if (!PodeSubstituir)
        {
            throw new InvalidOperationException("Só se substitui título aberto ou parcial.");
        }

        Status = StatusDoTitulo.Substituido;
    }

    /// <summary>
    /// Tira do título o que já foi baixado, para virar um título próprio, quitado (a substituição de um título parcial): este fica valendo só
    /// o saldo, sem baixa. Devolve o valor tirado; quem chama leva junto as baixas.
    /// </summary>
    public decimal SepararBaixado()
    {
        if (Status != StatusDoTitulo.Parcial)
        {
            throw new InvalidOperationException("Só se separa o baixado de título parcial.");
        }

        var baixado = ValorBaixado;
        Valor -= baixado;
        ValorBaixado = 0;
        return baixado;
    }

    /// <summary>O título trocado segue o documento que o gerou: cancelar a venda cancela também o que foi substituído.</summary>
    public void CancelarSubstituido()
    {
        if (Status != StatusDoTitulo.Substituido)
        {
            throw new InvalidOperationException("Só se cancela por aqui o título substituído.");
        }

        Status = StatusDoTitulo.Cancelado;
    }

    /// <summary>
    /// Reduz o que se deve (peça devolvida), sem mover dinheiro. O que já foi baixado fica; se não sobra saldo, o título fica quitado
    /// ou, sem nenhuma baixa, cancelado.
    /// </summary>
    public void ReduzirValor(decimal valor)
    {
        if (Status is not (StatusDoTitulo.Aberto or StatusDoTitulo.Parcial))
        {
            throw new InvalidOperationException("Só se abate título aberto ou parcial.");
        }

        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(valor, 0m);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(valor, Saldo);

        if (valor == Saldo && ValorBaixado == 0)
        {
            Status = StatusDoTitulo.Cancelado;
            return;
        }

        Valor -= valor;
        if (Saldo == 0)
        {
            Status = StatusDoTitulo.Quitado;
        }
    }

    public void Cancelar()
    {
        if (!PodeCancelar)
        {
            throw new InvalidOperationException("Só se cancela título aberto e sem baixa.");
        }

        Status = StatusDoTitulo.Cancelado;
    }
}
