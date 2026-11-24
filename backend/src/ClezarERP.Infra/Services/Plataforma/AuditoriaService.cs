using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Plataforma.Auditoria;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Plataforma;

public sealed class AuditoriaService(ClezarDbContext db) : IAuditoriaService
{
    // O log é gravado em UTC; o dia do filtro é o de Brasília (UTC-3, sem horário de verão).
    private static readonly TimeSpan Brasilia = TimeSpan.FromHours(-3);

    public async Task<PaginaDeResultado<RegistroDeAuditoriaDto>> ListarAsync(FiltroDeAuditoria filtro, CancellationToken ct)
    {
        var tamanho = Math.Clamp(filtro.Tamanho, 1, ParametrosDeListagem.TamanhoMaximo);
        var pagina = Math.Max(filtro.Pagina, 1);

        // A RLS já deixa só as linhas da empresa da sessão (e as de sistema sem empresa não aparecem).
        var consulta = db.AuditLogs.AsNoTracking().Where(a => a.EmpresaId != null);
        if (!string.IsNullOrWhiteSpace(filtro.Entidade))
        {
            consulta = consulta.Where(a => a.Entidade == filtro.Entidade);
        }

        if (!string.IsNullOrWhiteSpace(filtro.EntidadeId))
        {
            consulta = consulta.Where(a => a.EntidadeId == filtro.EntidadeId);
        }

        if (filtro.UsuarioId is { } usuarioId)
        {
            consulta = consulta.Where(a => a.UsuarioId == usuarioId);
        }

        if (!string.IsNullOrWhiteSpace(filtro.Acao))
        {
            consulta = consulta.Where(a => a.Acao == filtro.Acao);
        }

        if (filtro.De is { } de)
        {
            var inicio = DateTime.SpecifyKind(de.ToDateTime(TimeOnly.MinValue) - Brasilia, DateTimeKind.Utc);
            consulta = consulta.Where(a => a.CriadoEm >= inicio);
        }

        if (filtro.Ate is { } ate)
        {
            var fim = DateTime.SpecifyKind(ate.AddDays(1).ToDateTime(TimeOnly.MinValue) - Brasilia, DateTimeKind.Utc);
            consulta = consulta.Where(a => a.CriadoEm < fim);
        }

        var total = await consulta.CountAsync(ct);
        var itens = await consulta
            .OrderByDescending(a => a.CriadoEm).ThenByDescending(a => a.Id)
            .Skip((pagina - 1) * tamanho).Take(tamanho)
            .Select(a => new
            {
                a.Id,
                a.CriadoEm,
                a.UsuarioId,
                Usuario = db.Usuarios.Where(u => u.Id == a.UsuarioId).Select(u => u.Nome).FirstOrDefault(),
                a.Entidade,
                a.EntidadeId,
                a.Acao,
                a.Alteracoes,
            })
            .ToListAsync(ct);

        return new PaginaDeResultado<RegistroDeAuditoriaDto>(
            [.. itens.Select(i => new RegistroDeAuditoriaDto(i.Id, DateTime.SpecifyKind(i.CriadoEm, DateTimeKind.Utc), i.UsuarioId, i.Usuario ?? "Sistema", i.Entidade, i.EntidadeId, i.Acao, i.Alteracoes))],
            total);
    }

    public async Task<IReadOnlyList<string>> EntidadesAsync(CancellationToken ct) =>
        await db.AuditLogs.AsNoTracking().Where(a => a.EmpresaId != null).Select(a => a.Entidade).Distinct().OrderBy(e => e).ToListAsync(ct);
}
