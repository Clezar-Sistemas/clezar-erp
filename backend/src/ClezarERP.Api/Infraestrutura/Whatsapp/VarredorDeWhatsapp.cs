using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>
/// Rede de segurança da fila: de tempos em tempos passa por cada empresa ativa e despacha o que ficou esperando (número que acabou de
/// conectar, mensagem adiada, envio preso por um reinício do worker). O caminho normal é por evento; isto cobre o que o evento perdeu.
/// </summary>
public sealed partial class VarredorDeWhatsapp(IServiceScopeFactory escopos, IOptions<WhatsappWorkerOptions> opcoes, ILogger<VarredorDeWhatsapp> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var intervalo = TimeSpan.FromSeconds(Math.Max(5, opcoes.Value.SegundosEntreVarreduras));
        using var relogio = new PeriodicTimer(intervalo);
        while (await relogio.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await VarrerTodasAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                Falhou(log, ex);
            }
        }
    }

    internal async Task VarrerTodasAsync(CancellationToken ct)
    {
        List<Guid> empresas;
        await using (var escopo = escopos.CreateAsyncScope())
        {
            empresas = await escopo.ServiceProvider.GetRequiredService<ClezarDbContext>().Empresas.AsNoTracking().Where(e => e.Ativa).Select(e => e.Id).ToListAsync(ct);
        }

        foreach (var empresaId in empresas)
        {
            // Um escopo por empresa: o RLS filtra pelo banco e uma empresa com problema não atrapalha as outras.
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                escopo.ServiceProvider.GetRequiredService<IEmpresaDoProcesso>().Definir(empresaId);
                await escopo.ServiceProvider.GetRequiredService<IDespachanteDeWhatsapp>().VarrerAsync(ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                FalhouNaEmpresa(log, ex, empresaId);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "A varredura da fila de WhatsApp falhou.")]
    private static partial void Falhou(ILogger log, Exception ex);

    [LoggerMessage(Level = LogLevel.Error, Message = "A varredura da fila de WhatsApp falhou na empresa {EmpresaId}.")]
    private static partial void FalhouNaEmpresa(ILogger log, Exception ex, Guid empresaId);
}
