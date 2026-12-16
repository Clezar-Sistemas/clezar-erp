using System.Collections.Concurrent;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>
/// Entrega ao worker as mensagens pendentes de cada número conectado (ADR 0018). Manda só um lote pequeno por vez: o worker guarda a fila
/// em memória, então o que está "enviando" é o que se perde se ele reiniciar. Cada resposta do worker abre espaço para o próximo lote.
/// </summary>
public sealed class DespachanteDeWhatsapp(
    ClezarDbContext db,
    ITenantContext tenant,
    IGatewayDoWhatsapp gateway,
    TimeProvider relogio) : IDespachanteDeWhatsapp
{
    public const int TamanhoDoLote = 10;

    public static readonly TimeSpan PrazoDoEnvio = TimeSpan.FromMinutes(10);

    private static readonly TimeSpan EsperaSemWorker = TimeSpan.FromSeconds(30);

    // O limite diário só zera na virada do dia do worker (ou quando o aumentam no painel dele): basta perguntar de vez em quando.
    private static readonly TimeSpan EsperaNoLimite = TimeSpan.FromMinutes(15);

    // Evita dois despachos ao mesmo tempo do mesmo número neste processo; entre processos, a concorrência otimista (xmin) decide.
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> Trancas = new();

    private Guid EmpresaId => tenant.EmpresaId ?? throw new InvalidOperationException("Sem empresa na sessão.");

    public async Task DespacharAsync(Guid numeroId, CancellationToken ct)
    {
        var tranca = Trancas.GetOrAdd(numeroId, _ => new SemaphoreSlim(1, 1));
        await tranca.WaitAsync(ct);
        try
        {
            await DespacharSemTrancaAsync(numeroId, ct);
        }
        finally
        {
            tranca.Release();
        }
    }

    public async Task VarrerAsync(CancellationToken ct)
    {
        var agora = relogio.GetUtcNow().UtcDateTime;
        var limiteDoPreso = agora - PrazoDoEnvio;
        var presas = await db.MensagensDeWhatsapp
            .Where(m => m.Status == StatusDaMensagem.Enviando && m.AtualizadoEm < limiteDoPreso)
            .ToListAsync(ct);
        foreach (var mensagem in presas)
        {
            RegistrarFalha(mensagem, "O envio não terminou a tempo.", agora);
        }

        if (presas.Count > 0)
        {
            await SalvarAsync(ct);
        }

        var numeros = await db.NumerosDeWhatsapp
            .AsNoTracking()
            .Where(n => n.Status == StatusDoNumero.Conectado
                && db.MensagensDeWhatsapp.Any(m => m.NumeroId == n.Id && m.Status == StatusDaMensagem.Pendente && m.EnviarApos <= agora))
            .Select(n => n.Id)
            .ToListAsync(ct);
        foreach (var id in numeros)
        {
            await DespacharAsync(id, ct);
        }
    }

    /// <summary>Marca a falha de uma tentativa: volta para a fila com espera crescente, ou desiste depois do máximo de tentativas.</summary>
    internal static void RegistrarFalha(MensagemDeWhatsapp mensagem, string motivo, DateTime agora)
    {
        mensagem.Tentativas++;
        mensagem.Erro = motivo.Length > 300 ? motivo[..300] : motivo;
        if (mensagem.Tentativas >= MensagemDeWhatsapp.MaximoDeTentativas)
        {
            mensagem.Status = StatusDaMensagem.Falhou;
            return;
        }

        mensagem.Status = StatusDaMensagem.Pendente;
        mensagem.EnviarApos = agora.AddMinutes(mensagem.Tentativas);
    }

    private async Task DespacharSemTrancaAsync(Guid numeroId, CancellationToken ct)
    {
        var numero = await db.NumerosDeWhatsapp.AsNoTracking().FirstOrDefaultAsync(n => n.Id == numeroId, ct);
        if (numero is not { Status: StatusDoNumero.Conectado })
        {
            return;
        }

        var agora = relogio.GetUtcNow().UtcDateTime;
        var enviando = await db.MensagensDeWhatsapp.CountAsync(m => m.NumeroId == numeroId && m.Status == StatusDaMensagem.Enviando, ct);

        // O lote limita quantas ficam na memória do worker de uma vez.
        var vagas = TamanhoDoLote - enviando;
        if (vagas <= 0)
        {
            return;
        }

        // A ordem vale mais que a pressa: enquanto uma espera nova tentativa, as seguintes para o mesmo contato esperam com ela.
        var lote = await db.MensagensDeWhatsapp
            .Where(m => m.NumeroId == numeroId && m.Status == StatusDaMensagem.Pendente && m.EnviarApos <= agora
                && !db.MensagensDeWhatsapp.Any(a => a.NumeroId == numeroId && a.Destino == m.Destino && a.CriadoEm < m.CriadoEm
                    && a.Status == StatusDaMensagem.Pendente && a.EnviarApos > agora))
            .OrderBy(m => m.CriadoEm)
            .Take(vagas)
            .ToListAsync(ct);
        if (lote.Count == 0)
        {
            return;
        }

        foreach (var mensagem in lote)
        {
            mensagem.Status = StatusDaMensagem.Enviando;
        }

        if (!await SalvarAsync(ct))
        {
            return; // Outro processo pegou as mesmas mensagens; ele cuida delas.
        }

        var contatosSegurados = new HashSet<string>();
        for (var i = 0; i < lote.Count; i++)
        {
            var mensagem = lote[i];
            if (contatosSegurados.Contains(mensagem.Destino))
            {
                Devolver(mensagem, null, agora + EsperaSemWorker);
                continue;
            }

            var resposta = await EntregarAsync(numero.Id, mensagem, ct);
            if (resposta.Ok)
            {
                continue;
            }

            if (resposta.LimiteAtingido)
            {
                await AdiarPeloLimiteAsync(numeroId, lote.Skip(i), resposta.Erro, agora, ct);
                break;
            }

            // O worker está fora do ar ou recusou o pedido: a mensagem não chegou a ser tentada, então não gasta uma tentativa.
            Devolver(mensagem, resposta.Erro, agora + EsperaSemWorker);
            contatosSegurados.Add(mensagem.Destino);
        }

        await SalvarAsync(ct);
    }

    /// <summary>Limite diário: o resto do lote e o que mais esperava neste número ficam para depois, sem gastar tentativas.</summary>
    private async Task AdiarPeloLimiteAsync(Guid numeroId, IEnumerable<MensagemDeWhatsapp> restoDoLote, string? motivo, DateTime agora, CancellationToken ct)
    {
        var naFila = await db.MensagensDeWhatsapp
            .Where(m => m.NumeroId == numeroId && m.Status == StatusDaMensagem.Pendente && m.EnviarApos <= agora)
            .ToListAsync(ct);
        foreach (var mensagem in restoDoLote.Union(naFila))
        {
            Devolver(mensagem, motivo, agora + EsperaNoLimite);
        }
    }

    private static void Devolver(MensagemDeWhatsapp mensagem, string? motivo, DateTime enviarApos)
    {
        mensagem.Status = StatusDaMensagem.Pendente;
        mensagem.Erro = motivo;
        mensagem.EnviarApos = enviarApos;
    }

    private async Task<ResultadoDoGateway> EntregarAsync(Guid numeroId, MensagemDeWhatsapp mensagem, CancellationToken ct)
    {
        try
        {
            return await gateway.EnviarAsync(EmpresaId, numeroId, mensagem.Id, mensagem.Destino, mensagem.Texto, mensagem.Fotos, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TimeoutException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            return ResultadoDoGateway.Falha("O serviço de WhatsApp não respondeu.");
        }
    }

    /// <summary>Grava; false se outro processo mexeu nas mesmas linhas (as alterações locais são descartadas).</summary>
    private async Task<bool> SalvarAsync(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return false;
        }
    }
}
