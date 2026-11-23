using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Um lançamento no histórico do estoque, que nunca é editado nem apagado (para corrigir, lança-se outro).
/// <see cref="Quantidade"/> é a variação, com sinal (saída é negativa), e <see cref="SaldoApos"/> o saldo do SKU depois dela.
/// A data do lançamento é <see cref="EntidadeBase.CriadoEm"/>.
/// </summary>
public sealed class MovimentacaoEstoque : EntidadeTenant
{
    public Guid SkuId { get; set; }

    public Sku Sku { get; set; } = null!;

    public TipoDeMovimentacao Tipo { get; set; }

    public int Quantidade { get; set; }

    public int SaldoApos { get; set; }

    public string? Observacao { get; set; }

    /// <summary>De onde veio a movimentação (uma venda, uma ficha...), em tipo e id. Vazio quando foi lançada à mão.</summary>
    public string? OrigemTipo { get; set; }

    public Guid? OrigemId { get; set; }
}
