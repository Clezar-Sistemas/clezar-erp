using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Compras;

public enum StatusDaCompra
{
    Registrada,
    Cancelada,
}

/// <summary>
/// O registro de uma compra de fornecedor (tecido, aviamento, embalagem...). Só registra e gera as contas a pagar: não mexe em estoque
/// nem em custo. Não se edita depois de registrada (cancela e refaz); por isso o <see cref="Total"/> fica gravado.
/// </summary>
public sealed class Compra : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }

    public Guid FornecedorId { get; set; }

    public Fornecedor Fornecedor { get; set; } = null!;

    public DateOnly Data { get; set; }

    /// <summary>O número da nota ou do pedido do fornecedor, se houver.</summary>
    public string? DocumentoDoFornecedor { get; set; }

    public Guid CondicaoDePagamentoId { get; set; }

    public CondicaoDePagamento CondicaoDePagamento { get; set; } = null!;

    public Guid CategoriaFinanceiraId { get; set; }

    public CategoriaFinanceira CategoriaFinanceira { get; set; } = null!;

    public decimal Desconto { get; set; }

    /// <summary>Frete e outras despesas que se somam ao valor dos itens.</summary>
    public decimal Frete { get; set; }

    /// <summary>Soma dos itens menos o desconto mais o frete. Gravado ao registrar.</summary>
    public decimal Total { get; set; }

    public string? Observacao { get; set; }

    public StatusDaCompra Status { get; private set; } = StatusDaCompra.Registrada;

    public DateOnly? CanceladaEm { get; private set; }

    public string? MotivoDoCancelamento { get; private set; }

    public List<ItemDeCompra> Itens { get; set; } = [];

    /// <summary>A soma dos itens, sem desconto nem frete.</summary>
    public decimal Subtotal => Itens.Sum(i => i.Total);

    /// <summary>Calcula o <see cref="Total"/> a partir dos itens, do desconto e do frete.</summary>
    public void CalcularTotal() => Total = Subtotal - Desconto + Frete;

    public void Cancelar(DateOnly data, string motivo)
    {
        if (Status == StatusDaCompra.Cancelada)
        {
            throw new InvalidOperationException("A compra já está cancelada.");
        }

        ArgumentException.ThrowIfNullOrWhiteSpace(motivo);
        Status = StatusDaCompra.Cancelada;
        CanceladaEm = data;
        MotivoDoCancelamento = motivo;
    }
}

/// <summary>Uma linha da compra, em texto livre: o que se compra não é Produto do catálogo (pijama).</summary>
public sealed class ItemDeCompra : EntidadeTenant
{
    public Guid CompraId { get; set; }

    public Compra Compra { get; set; } = null!;

    /// <summary>A posição do item na compra, a partir de 1.</summary>
    public int Ordem { get; set; }

    public string Descricao { get; set; } = "";

    public string Unidade { get; set; } = "un";

    public decimal Quantidade { get; set; }

    public decimal ValorUnitario { get; set; }

    /// <summary>Quantidade × valor unitário, arredondado em centavos.</summary>
    public decimal Total { get; private set; }

    public void CalcularTotal() => Total = Math.Round(Quantidade * ValorUnitario, 2, MidpointRounding.AwayFromZero);
}
