using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Financeiro.ContasRecorrentes;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Manutencao;

/// <summary>
/// Uma vez por dia (e ao subir) gera as contas a pagar das recorrentes de cada empresa ativa, até as que vencem no mês de daqui a 15 dias:
/// o aluguel do dia 5 aparece antes de o mês virar. Gerar de novo não duplica, porque cada conta guarda o último mês gerado.
/// </summary>
public sealed partial class GeracaoDiariaDeRecorrentes(IServiceScopeFactory escopos, TimeProvider relogio, ILogger<GeracaoDiariaDeRecorrentes> log) : BackgroundService
{
    private const int DiasDeAntecedencia = 15;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var intervalo = new PeriodicTimer(TimeSpan.FromHours(24));
        do
        {
            try
            {
                await GerarTodasAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                Falhou(log, ex);
            }
        }
        while (await intervalo.WaitForNextTickAsync(stoppingToken));
    }

    public async Task<int> GerarTodasAsync(CancellationToken ct)
    {
        List<Guid> empresas;
        await using (var escopo = escopos.CreateAsyncScope())
        {
            empresas = await escopo.ServiceProvider.GetRequiredService<ClezarDbContext>().Empresas.AsNoTracking().Where(e => e.Ativa).Select(e => e.Id).ToListAsync(ct);
        }

        var ate = RelogioDoBrasil.Hoje(relogio).AddDays(DiasDeAntecedencia);
        var gerados = 0;
        foreach (var empresaId in empresas)
        {
            // Um escopo por empresa: o RLS filtra pelo banco e uma empresa com problema não atrapalha as outras.
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                escopo.ServiceProvider.GetRequiredService<IEmpresaDoProcesso>().Definir(empresaId);
                var resultado = await escopo.ServiceProvider.GetRequiredService<IContaRecorrenteService>().GerarAsync(ate, ct);
                gerados += resultado.Valor?.TitulosGerados ?? 0;
                if (resultado.Valor is { ComFalha: > 0 } comFalha)
                {
                    ContasComFalha(log, comFalha.ComFalha, empresaId);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                FalhouNaEmpresa(log, ex, empresaId);
            }
        }

        return gerados;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "A geração das contas recorrentes falhou.")]
    private static partial void Falhou(ILogger log, Exception ex);

    [LoggerMessage(Level = LogLevel.Error, Message = "A geração das contas recorrentes falhou na empresa {EmpresaId}.")]
    private static partial void FalhouNaEmpresa(ILogger log, Exception ex, Guid empresaId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "{Quantidade} conta(s) recorrente(s) não puderam ser geradas na empresa {EmpresaId}.")]
    private static partial void ContasComFalha(ILogger log, int quantidade, Guid empresaId);
}
