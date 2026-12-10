using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Vendas;

public enum StatusDaVenda
{
    Gerada,
    Cancelada,
}

/// <summary>De onde veio a venda: o balcão, o WhatsApp (lançamento manual), o acerto de uma ficha ou a entrega de uma encomenda.</summary>
public enum OrigemDaVenda
{
    Balcao,
    WhatsApp,
    Ficha,
    Encomenda,
}

public enum TipoDePreco
{
    Varejo,
    Atacado,
}

/// <summary>De onde saiu cada peça da venda: do estoque, de uma encomenda já fabricada ou do saldo de uma ficha. Cancelar devolve a peça ao mesmo lugar.</summary>
public enum OrigemDoItem
{
    Estoque,
    Encomenda,
    Ficha,
}

/// <summary>
/// Uma venda (<c>VEN</c>). Quem compra é um cliente <b>ou</b> um revendedor (o acerto de ficha); sem nenhum dos dois, é consumidor final.
/// Os pagamentos não têm tabela: são as contas a receber da venda (origem <c>Venda</c>), que já guardam meio, parcelas, bandeira, taxa
/// e líquido. Só cliente, data e observação se editam (ADR 0023); o resto é cancelar e refazer, ou troca.
/// </summary>
public sealed class Venda : EntidadeTenant, IEntidadeNumerada
{
    public const string OrigemDosTitulos = "Venda";

    public long Numero { get; set; }

    public Guid? ClienteId { get; set; }

    public Cliente? Cliente { get; set; }

    public Guid? RevendedorId { get; set; }

    public Revendedor? Revendedor { get; set; }

    public DateOnly Data { get; set; }

    public OrigemDaVenda Origem { get; set; }

    public TipoDePreco TipoDePreco { get; set; }

    /// <summary>Desconto sobre a venda toda, além do de cada item.</summary>
    public decimal Desconto { get; set; }

    /// <summary>Soma dos itens (já com o desconto de cada um) menos o <see cref="Desconto"/>. Gravado ao registrar.</summary>
    public decimal Total { get; set; }

    public string? Observacao { get; set; }

    public StatusDaVenda Status { get; private set; } = StatusDaVenda.Gerada;

    public DateOnly? CanceladaEm { get; private set; }

    public string? MotivoDoCancelamento { get; private set; }

    public List<ItemDeVenda> Itens { get; set; } = [];

    /// <summary>A soma dos itens, sem o desconto da venda.</summary>
    public decimal Subtotal => Itens.Sum(i => i.Total);

    public void CalcularTotal() => Total = Subtotal - Desconto;

    public void Cancelar(DateOnly data, string motivo)
    {
        if (Status == StatusDaVenda.Cancelada)
        {
            throw new InvalidOperationException("A venda já está cancelada.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(motivo);
        Status = StatusDaVenda.Cancelada;
        CanceladaEm = data;
        MotivoDoCancelamento = motivo;
    }
}

/// <summary>Uma linha da venda: um SKU (produto × tamanho), com o preço do dia copiado (mudar o preço do produto depois não altera a venda).</summary>
public sealed class ItemDeVenda : EntidadeTenant
{
    public Guid VendaId { get; set; }

    public Venda Venda { get; set; } = null!;

    public int Ordem { get; set; }

    public const string ReferenciaSobMedida = "Sob medida";

    /// <summary>Nulo na peça sob medida (encomenda de algo que não está no cadastro), que se identifica pela <see cref="Descricao"/>.</summary>
    public Guid? SkuId { get; set; }

    public Sku? Sku { get; set; }

    public string? Descricao { get; set; }

    public string? TamanhoLivre { get; set; }

    public int Quantidade { get; set; }

    public decimal PrecoUnitario { get; set; }

    /// <summary>Desconto deste item, em reais (não por unidade).</summary>
    public decimal Desconto { get; set; }

    /// <summary>Quantidade × preço, menos o desconto do item. Gravado ao registrar.</summary>
    public decimal Total { get; private set; }

    /// <summary>O custo do produto no dia da venda, copiado como o preço. Nulo se o produto não tinha custo: a margem não se calcula.</summary>
    public decimal? CustoUnitario { get; set; }

    public OrigemDoItem Origem { get; set; } = OrigemDoItem.Estoque;

    /// <summary>O item da ficha ou da encomenda de onde a peça veio (vazio quando saiu do estoque).</summary>
    public Guid? OrigemItemId { get; set; }

    public void CalcularTotal() => Total = Math.Round(Quantidade * PrecoUnitario, 2, MidpointRounding.AwayFromZero) - Desconto;
}
