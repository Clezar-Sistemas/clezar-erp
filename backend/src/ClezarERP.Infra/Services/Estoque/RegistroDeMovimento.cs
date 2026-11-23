using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// O único lugar que mexe no saldo: soma a variação e lança a movimentação no mesmo salvamento (a mesma transação), com o
/// saldo de depois. Quem chama confere antes que o saldo não fica negativo.
/// </summary>
public static class RegistroDeMovimento
{
    /// <param name="saldo">O saldo atual do SKU; nulo se ele nunca teve movimentação (nasce aqui).</param>
    /// <returns>O saldo, já com a variação.</returns>
    public static SaldoEstoque Aplicar(ClezarDbContext db, SaldoEstoque? saldo, Guid skuId, TipoDeMovimentacao tipo, int variacao, string? observacao, string? origemTipo = null, Guid? origemId = null)
    {
        if (saldo is null)
        {
            saldo = new SaldoEstoque { SkuId = skuId };
            db.Saldos.Add(saldo);
        }

        saldo.Quantidade += variacao;
        db.Movimentacoes.Add(new MovimentacaoEstoque
        {
            SkuId = skuId,
            Tipo = tipo,
            Quantidade = variacao,
            SaldoApos = saldo.Quantidade,
            Observacao = string.IsNullOrWhiteSpace(observacao) ? null : observacao.Trim(),
            OrigemTipo = origemTipo,
            OrigemId = origemId,
        });
        return saldo;
    }
}
