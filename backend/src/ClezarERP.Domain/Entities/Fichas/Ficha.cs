using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Fichas;

public enum StatusDaFicha
{
    /// <summary>Enviada e ainda sem nenhum acerto.</summary>
    Aberta,

    /// <summary>Já teve acerto, mas ainda há peça com o revendedor.</summary>
    Parcial,

    /// <summary>Não há mais peça com o revendedor: tudo foi vendido, devolvido ou passado para outra ficha.</summary>
    Finalizada,

    Cancelada,
}

/// <summary>
/// Uma ficha (<c>FIC</c>): mercadoria que o revendedor leva em consignação e acerta depois. A remessa tira as peças do estoque; o acerto
/// diz o que foi vendido (gera uma venda de origem ficha), o que voltou (devolve ao estoque) e o que continua com ele (fica na ficha ou
/// passa para uma nova). Não se edita: cancela-se (só sem acerto) e refaz-se. A comissão do revendedor é um percentual que vira desconto
/// no que ele vendeu.
/// </summary>
public sealed class Ficha : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }

    public Guid RevendedorId { get; set; }

    public Revendedor Revendedor { get; set; } = null!;

    public DateOnly DataDeEnvio { get; set; }

    /// <summary>Até quando se espera o acerto. Passando dele, a ficha aberta ou parcial é "atrasada".</summary>
    public DateOnly? PrazoDeAcerto { get; set; }

    /// <summary>Percentual do que o revendedor vendeu que fica com ele (de 0 a 100). Vira desconto nos itens da venda do acerto.</summary>
    public decimal ComissaoPercentual { get; set; }

    public string? Observacao { get; set; }

    public StatusDaFicha Status { get; private set; } = StatusDaFicha.Aberta;

    public DateOnly? CanceladaEm { get; private set; }

    public string? MotivoDoCancelamento { get; private set; }

    public List<ItemDeFicha> Itens { get; set; } = [];

    public List<AcertoDeFicha> Acertos { get; set; } = [];

    /// <summary>Peças que ainda estão com o revendedor.</summary>
    public int PecasEmPoder => Itens.Sum(i => i.Saldo);

    /// <summary>Confere o status pelo que há nos itens. Ficha cancelada não muda.</summary>
    public void Reavaliar()
    {
        if (Status == StatusDaFicha.Cancelada)
        {
            return;
        }

        Status = PecasEmPoder == 0 ? StatusDaFicha.Finalizada
            : Itens.Any(i => i.Vendida > 0 || i.Devolvida > 0 || i.Transferida > 0) ? StatusDaFicha.Parcial
            : StatusDaFicha.Aberta;
    }

    public void Cancelar(DateOnly data, string motivo)
    {
        if (Status != StatusDaFicha.Aberta)
        {
            throw new InvalidOperationException("Só se cancela a ficha aberta, sem nenhum acerto.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(motivo);
        Status = StatusDaFicha.Cancelada;
        CanceladaEm = data;
        MotivoDoCancelamento = motivo;
    }
}

/// <summary>Uma peça da ficha: o SKU, quanto foi enviado e o que já aconteceu com ele. O preço é o de atacado do dia do envio, copiado.</summary>
public sealed class ItemDeFicha : EntidadeTenant
{
    public Guid FichaId { get; set; }

    public Ficha Ficha { get; set; } = null!;

    public int Ordem { get; set; }

    public Guid SkuId { get; set; }

    public Sku Sku { get; set; } = null!;

    public int Enviada { get; set; }

    public int Vendida { get; set; }

    public int Devolvida { get; set; }

    /// <summary>O que o acerto deixou com o revendedor e passou para uma nova ficha.</summary>
    public int Transferida { get; set; }

    public decimal PrecoUnitario { get; set; }

    /// <summary>O que ainda está com o revendedor.</summary>
    public int Saldo => Enviada - Vendida - Devolvida - Transferida;
}

/// <summary>Um acerto da ficha: o dia, a venda que ele gerou (se algo foi vendido) e a nova ficha que recebeu o saldo (se ele ficou com o revendedor).</summary>
public sealed class AcertoDeFicha : EntidadeTenant
{
    public Guid FichaId { get; set; }

    public Ficha Ficha { get; set; } = null!;

    public DateOnly Data { get; set; }

    public Guid? VendaId { get; set; }

    public Guid? NovaFichaId { get; set; }

    public string? Observacao { get; set; }

    public List<ItemDeAcerto> Itens { get; set; } = [];
}

public sealed class ItemDeAcerto : EntidadeTenant
{
    public Guid AcertoId { get; set; }

    public AcertoDeFicha Acerto { get; set; } = null!;

    public Guid ItemDeFichaId { get; set; }

    public int Vendida { get; set; }

    public int Devolvida { get; set; }

    public int Transferida { get; set; }
}
