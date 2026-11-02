using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Idempotencia;

/// <summary>Onde ficam as respostas já dadas a cada <c>Idempotency-Key</c>. O filtro decide o que fazer; isto só guarda e busca.</summary>
public interface IRegistroDeIdempotencia
{
    Task<IdempotencyRecord?> BuscarAsync(Guid usuarioId, string chave, CancellationToken ct);

    /// <summary>Reserva a chave antes de executar a action. Devolve nulo se outra requisição já a reservou (corrida).</summary>
    Task<IdempotencyRecord?> ReservarAsync(Guid usuarioId, Guid? empresaId, string chave, string hashDaRequisicao, CancellationToken ct);

    /// <summary>Guarda a resposta definitiva, para ser repetida nas próximas vezes.</summary>
    Task ConcluirAsync(Guid id, int status, string? corpo);

    /// <summary>Apaga a reserva: falha do servidor não é resposta definitiva, a chave volta a valer para nova tentativa.</summary>
    Task LiberarAsync(Guid id);
}

public sealed class RegistroDeIdempotenciaEf(ClezarDbContext db) : IRegistroDeIdempotencia
{
    public Task<IdempotencyRecord?> BuscarAsync(Guid usuarioId, string chave, CancellationToken ct) =>
        db.IdempotencyRecords.AsNoTracking().SingleOrDefaultAsync(r => r.UsuarioId == usuarioId && r.Chave == chave, ct);

    public async Task<IdempotencyRecord?> ReservarAsync(Guid usuarioId, Guid? empresaId, string chave, string hashDaRequisicao, CancellationToken ct)
    {
        var registro = new IdempotencyRecord { UsuarioId = usuarioId, EmpresaId = empresaId, Chave = chave, HashRequisicao = hashDaRequisicao };
        db.IdempotencyRecords.Add(registro);
        try
        {
            await db.SaveChangesAsync(ct);
            return registro;
        }
        catch (DbUpdateException)
        {
            return null;
        }
    }

    public async Task ConcluirAsync(Guid id, int status, string? corpo) =>
        await db.IdempotencyRecords.Where(r => r.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.StatusCode, status).SetProperty(r => r.Corpo, corpo), CancellationToken.None);

    public async Task LiberarAsync(Guid id)
    {
        db.ChangeTracker.Clear();
        await db.IdempotencyRecords.Where(r => r.Id == id).ExecuteDeleteAsync(CancellationToken.None);
    }
}
