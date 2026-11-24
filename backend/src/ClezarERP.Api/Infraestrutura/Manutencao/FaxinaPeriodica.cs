using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Plataforma;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Manutencao;

/// <summary>
/// Uma vez por dia (e ao subir) chama a <see cref="LimpezaDeRegistros"/>: uma vez sem empresa (tokens e registros de sistema) e uma por
/// empresa, porque o RLS esconde da API as linhas das outras. Falha numa empresa não impede as demais, nem derruba a API.
/// </summary>
public sealed partial class FaxinaPeriodica(IServiceScopeFactory escopos, ILogger<FaxinaPeriodica> log) : BackgroundService
{
    internal static readonly TimeSpan Intervalo = TimeSpan.FromHours(24);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var relogio = new PeriodicTimer(Intervalo);
        do
        {
            try
            {
                await LimparTudoAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                Falhou(log, ex);
            }
        }
        while (await relogio.WaitForNextTickAsync(stoppingToken));
    }

    public async Task<(int Idempotencia, int Tokens)> LimparTudoAsync(CancellationToken ct)
    {
        int idempotencia, tokens;
        List<Guid> empresas;
        await using (var escopo = escopos.CreateAsyncScope())
        {
            var limpeza = escopo.ServiceProvider.GetRequiredService<LimpezaDeRegistros>();
            tokens = await limpeza.LimparTokensVencidosAsync(ct);
            idempotencia = await limpeza.LimparIdempotenciaAsync(ct);
            empresas = await escopo.ServiceProvider.GetRequiredService<ClezarDbContext>().Empresas.AsNoTracking().Select(e => e.Id).ToListAsync(ct);
        }

        foreach (var empresaId in empresas)
        {
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                escopo.ServiceProvider.GetRequiredService<IEmpresaDoProcesso>().Definir(empresaId);
                idempotencia += await escopo.ServiceProvider.GetRequiredService<LimpezaDeRegistros>().LimparIdempotenciaAsync(ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                FalhouNaEmpresa(log, ex, empresaId);
            }
        }

        Concluida(log, idempotencia, tokens);
        return (idempotencia, tokens);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Limpeza periódica: {Idempotencia} registros de idempotência e {Tokens} tokens vencidos apagados.")]
    private static partial void Concluida(ILogger log, int idempotencia, int tokens);

    [LoggerMessage(Level = LogLevel.Error, Message = "A limpeza periódica falhou.")]
    private static partial void Falhou(ILogger log, Exception ex);

    [LoggerMessage(Level = LogLevel.Error, Message = "A limpeza periódica falhou na empresa {EmpresaId}.")]
    private static partial void FalhouNaEmpresa(ILogger log, Exception ex, Guid empresaId);
}
