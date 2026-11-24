using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Plataforma;

/// <summary>
/// Apaga o que só serve por um tempo e senão cresce para sempre: as respostas guardadas de <c>Idempotency-Key</c> e os refresh tokens
/// vencidos. Cada método enxerga o que o contexto enxerga (o RLS filtra a idempotência por empresa), então quem chama roda um por
/// empresa e mais um sem empresa.
/// </summary>
public sealed class LimpezaDeRegistros(ClezarDbContext db, TimeProvider relogio)
{
    /// <summary>Uma chave de idempotência só importa enquanto o cliente ainda pode repetir a requisição.</summary>
    public static readonly TimeSpan RetencaoDaIdempotencia = TimeSpan.FromDays(2);

    /// <summary>
    /// Depois de vencido, o token não vale mais nem para detectar reuso. A folga evita apagar um token que acabou de vencer e ainda
    /// pode ser reapresentado.
    /// </summary>
    public static readonly TimeSpan FolgaDosTokensVencidos = TimeSpan.FromDays(7);

    public Task<int> LimparIdempotenciaAsync(CancellationToken ct)
    {
        var limite = relogio.GetUtcNow().UtcDateTime - RetencaoDaIdempotencia;
        return db.IdempotencyRecords.Where(r => r.CriadoEm < limite).ExecuteDeleteAsync(ct);
    }

    public Task<int> LimparTokensVencidosAsync(CancellationToken ct)
    {
        var limite = relogio.GetUtcNow().UtcDateTime - FolgaDosTokensVencidos;
        return db.RefreshTokens.Where(t => t.ExpiraEm < limite).ExecuteDeleteAsync(ct);
    }
}
