using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>
/// A regra de uma ficha ativa (aberta ou parcial) por revendedor. Trava o revendedor até o fim da transação, para duas gravações ao mesmo
/// tempo não abrirem duas fichas. Não é índice no banco porque fichas anteriores à regra podem estar em dobro.
/// </summary>
internal static class FichaAtivaDoRevendedor
{
    public static async Task<Ficha?> BuscarAsync(ClezarDbContext db, Guid revendedorId, IReadOnlyCollection<Guid> ignorar, CancellationToken ct)
    {
        await db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({revendedorId.ToString()}, 0))", ct);
        return await db.Fichas.AsNoTracking()
            .Where(f => f.RevendedorId == revendedorId && !ignorar.Contains(f.Id) && (f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial))
            .OrderByDescending(f => f.Numero)
            .FirstOrDefaultAsync(ct);
    }

    public static string Recusa(Ficha ativa) =>
        $"O revendedor já tem a ficha {ApresentacaoDaFicha.Referenciar(ativa.Numero)} em aberto. Acerte-a para ele levar mais peças.";
}
