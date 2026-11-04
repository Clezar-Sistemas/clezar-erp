using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Quantas peças há de um <see cref="Sku"/>. Só muda por uma <see cref="MovimentacaoEstoque"/> (ADR 0007) e nunca fica
/// negativo. Nasce na primeira movimentação do SKU: SKU sem linha aqui tem saldo zero.
/// </summary>
public sealed class SaldoEstoque : EntidadeTenant
{
    public Guid SkuId { get; set; }

    public int Quantidade { get; set; }
}
