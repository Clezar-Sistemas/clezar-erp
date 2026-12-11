using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>
/// A reserva sai das próprias encomendas (o que é do estoque e ainda não foi entregue); nada é gravado à parte, então não há o que
/// dessincronizar. Como duas gravações ao mesmo tempo poderiam separar a mesma peça, quem separa ou tira peça livre faz fila numa trava
/// da empresa, solta no fim da transação.
/// </summary>
public sealed class ReservasDasEncomendas(ClezarDbContext db) : IReservasDeEstoque
{
    public async Task<IReadOnlyDictionary<Guid, int>> PorSkuAsync(IReadOnlyCollection<Guid> skuIds, CancellationToken ct) =>
        await db.ItensDeEncomenda
            .Where(i => i.DoEstoque && i.Encomenda.Status != StatusDaEncomenda.Cancelada && i.Entregue < i.Solicitada && skuIds.Contains(i.SkuId!.Value))
            .GroupBy(i => i.SkuId!.Value)
            .Select(g => new { g.Key, Quantidade = g.Sum(i => i.Solicitada - i.Entregue) })
            .ToDictionaryAsync(x => x.Key, x => x.Quantidade, ct);

    public async Task TravarAsync(CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("A trava do estoque vale até o fim da transação: abra uma antes.");
        }

        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(hashtextextended('estoque:' || coalesce(current_setting('app.empresa_id', true), ''), 0))", ct);
    }
}
