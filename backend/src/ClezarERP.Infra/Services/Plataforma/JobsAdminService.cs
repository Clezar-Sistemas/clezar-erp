using System.Collections.Concurrent;
using ClezarERP.Application.Plataforma.Jobs;
using ClezarERP.Domain.Entities.Plataforma;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ClezarERP.Infra.Services.Plataforma;

public sealed partial class JobsAdminService(ClezarDbContext db, IEnumerable<IJobDeAdministracao> jobs, TimeProvider relogio, ILogger<JobsAdminService> log) : IJobsAdminService
{
    private const int TamanhoDoHistorico = 30;

    /// <summary>Um job por vez, em toda a API: dois cliques seguidos não rodam a mesma tarefa em paralelo.</summary>
    private static readonly ConcurrentDictionary<string, byte> EmExecucao = new();

    public async Task<IReadOnlyList<JobDto>> ListarAsync(CancellationToken ct)
    {
        var chaves = jobs.Select(j => j.Chave).ToList();
        var ultimas = await db.ExecucoesDeJob.AsNoTracking()
            .Where(e => chaves.Contains(e.Chave))
            .GroupBy(e => e.Chave)
            .Select(g => g.OrderByDescending(e => e.IniciadoEm).First())
            .ToListAsync(ct);

        return [.. jobs.OrderBy(j => j.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(j => new JobDto(j.Chave, j.Nome, j.Descricao, ultimas.Where(e => e.Chave == j.Chave).Select(Mapear).FirstOrDefault()))];
    }

    public async Task<ResultadoJob> ExecutarAsync(string chave, Guid? usuarioId, CancellationToken ct)
    {
        var job = jobs.FirstOrDefault(j => j.Chave == chave);
        if (job is null)
        {
            return new ResultadoJob(null, FalhaJob.NaoEncontrado);
        }

        if (!EmExecucao.TryAdd(chave, 0))
        {
            return new ResultadoJob(null, FalhaJob.EmExecucao);
        }

        try
        {
            var login = usuarioId is { } id ? await db.Usuarios.Where(u => u.Id == id).Select(u => u.Login).SingleOrDefaultAsync(ct) : null;
            var execucao = new ExecucaoDeJob { Chave = chave, IniciadoEm = relogio.GetUtcNow().UtcDateTime, DisparadoPor = login ?? "sistema" };
            db.ExecucoesDeJob.Add(execucao);
            await db.SaveChangesAsync(ct);

            try
            {
                execucao.Mensagem = await job.ExecutarAsync(ct);
                execucao.Sucesso = true;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                JobFalhou(log, ex, chave);
                execucao.Sucesso = false;
                execucao.Mensagem = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
            }

            execucao.ConcluidoEm = relogio.GetUtcNow().UtcDateTime;
            await db.SaveChangesAsync(CancellationToken.None);
            return new ResultadoJob(Mapear(execucao), null);
        }
        finally
        {
            EmExecucao.TryRemove(chave, out _);
        }
    }

    public async Task<IReadOnlyList<ExecucaoDeJobDto>> HistoricoAsync(string? chave, CancellationToken ct)
    {
        var consulta = db.ExecucoesDeJob.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(chave))
        {
            consulta = consulta.Where(e => e.Chave == chave);
        }

        var itens = await consulta.OrderByDescending(e => e.IniciadoEm).Take(TamanhoDoHistorico).ToListAsync(ct);
        return [.. itens.Select(Mapear)];
    }

    private static ExecucaoDeJobDto Mapear(ExecucaoDeJob e) => new(e.Id, e.Chave, e.IniciadoEm, e.ConcluidoEm, e.Sucesso, e.Mensagem, e.DisparadoPor);

    [LoggerMessage(Level = LogLevel.Warning, Message = "O job {Chave} falhou.")]
    private static partial void JobFalhou(ILogger logger, Exception ex, string chave);
}
