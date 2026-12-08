using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Vendas;

/// <summary>
/// Peças que voltaram de uma venda (<c>DEV</c>), com ou sem troca. O valor delas primeiro paga o que se leva no lugar (a venda de troca); o que
/// sobrar abate o que a venda ainda tem a receber, e o resto sai de uma conta. Não se edita nem se cancela.
/// </summary>
public sealed class DevolucaoDeVenda : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }

    public Guid VendaId { get; set; }

    public Venda Venda { get; set; } = null!;

    public DateOnly Data { get; set; }

    public string Motivo { get; set; } = "";

    /// <summary>Quanto as peças devolvidas valeram na venda, já com os descontos dela.</summary>
    public decimal ValorDasPecas { get; set; }

    /// <summary>Quanto saiu das contas a receber da venda.</summary>
    public decimal ValorAbatido { get; set; }

    /// <summary>Quanto se devolveu em dinheiro, saindo de <see cref="ContaBancariaId"/>.</summary>
    public decimal ValorEstornado { get; set; }

    public Guid? ContaBancariaId { get; set; }

    /// <summary>A venda das peças levadas no lugar, quando houve troca.</summary>
    public Guid? VendaDeTrocaId { get; set; }

    public List<ItemDeDevolucao> Itens { get; set; } = [];
}

public sealed class ItemDeDevolucao : EntidadeTenant
{
    public Guid DevolucaoId { get; set; }

    public DevolucaoDeVenda Devolucao { get; set; } = null!;

    public Guid ItemDeVendaId { get; set; }

    public ItemDeVenda ItemDeVenda { get; set; } = null!;

    public int Quantidade { get; set; }

    public decimal Valor { get; set; }
}
