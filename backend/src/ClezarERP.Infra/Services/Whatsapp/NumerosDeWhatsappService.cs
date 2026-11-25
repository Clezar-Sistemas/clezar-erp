using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Numeros;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>Os números de WhatsApp da empresa e o ciclo de conexão deles (a sessão em si é do worker, via gateway).</summary>
public sealed class NumerosDeWhatsappService(
    ClezarDbContext db,
    ITenantContext tenant,
    IGatewayDoWhatsapp gateway,
    IPublicadorDeEventosDeWhatsapp eventos) : INumerosDeWhatsappService
{
    private const int MaximoDoApelido = 60;

    private Guid EmpresaId => tenant.EmpresaId ?? throw new InvalidOperationException("Sem empresa na sessão.");

    public async Task<IReadOnlyList<NumeroDeWhatsappDto>> ListarAsync(CancellationToken ct) =>
        (await db.NumerosDeWhatsapp.AsNoTracking().OrderBy(n => n.Apelido).ToListAsync(ct)).Select(Mapear).ToList();

    public async Task<ResultadoDeNumero> CriarAsync(NumeroDeWhatsappRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var apelido = dados.Apelido?.Trim() ?? string.Empty;
        if (apelido.Length == 0 || apelido.Length > MaximoDoApelido)
        {
            return new ResultadoDeNumero(null, "apelido", $"Dê um nome ao número, com até {MaximoDoApelido} letras.");
        }

        if (dados.LimiteDiario is < 1 or > NumeroDeWhatsapp.LimiteDiarioMaximo)
        {
            return new ResultadoDeNumero(null, "limiteDiario", $"O limite vai de 1 a {NumeroDeWhatsapp.LimiteDiarioMaximo} mensagens por dia.");
        }

        var numero = new NumeroDeWhatsapp { Apelido = apelido, LimiteDiario = dados.LimiteDiario };
        db.NumerosDeWhatsapp.Add(numero);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return new ResultadoDeNumero(null, "apelido", "Já existe um número com esse nome.");
        }

        return new ResultadoDeNumero(Mapear(numero));
    }

    public async Task<ResultadoDeNumero> ConectarAsync(Guid id, CancellationToken ct)
    {
        var numero = await db.NumerosDeWhatsapp.FirstOrDefaultAsync(n => n.Id == id, ct);
        if (numero is null)
        {
            return new ResultadoDeNumero(null, NaoEncontrado: true);
        }

        if (numero.Status == StatusDoNumero.Conectado)
        {
            return new ResultadoDeNumero(null, "status", "Esse número já está conectado.");
        }

        var resposta = await gateway.IniciarSessaoAsync(EmpresaId, numero.Id, ct);
        if (!resposta.Ok)
        {
            return new ResultadoDeNumero(null, "status", resposta.Erro ?? "Não foi possível iniciar a conexão.");
        }

        return await GravarStatusAsync(numero, StatusDoNumero.AguardandoQr, ct);
    }

    public async Task<ResultadoDeNumero> DesconectarAsync(Guid id, CancellationToken ct)
    {
        var numero = await db.NumerosDeWhatsapp.FirstOrDefaultAsync(n => n.Id == id, ct);
        if (numero is null)
        {
            return new ResultadoDeNumero(null, NaoEncontrado: true);
        }

        if (numero.Status != StatusDoNumero.Desconectado)
        {
            var resposta = await gateway.EncerrarSessaoAsync(EmpresaId, numero.Id, ct);
            if (!resposta.Ok)
            {
                return new ResultadoDeNumero(null, "status", resposta.Erro ?? "Não foi possível encerrar a conexão.");
            }
        }

        return await GravarStatusAsync(numero, StatusDoNumero.Desconectado, ct);
    }

    public async Task<ResultadoDeNumero> RemoverAsync(Guid id, CancellationToken ct)
    {
        var numero = await db.NumerosDeWhatsapp.FirstOrDefaultAsync(n => n.Id == id, ct);
        if (numero is null)
        {
            return new ResultadoDeNumero(null, NaoEncontrado: true);
        }

        if (numero.Status != StatusDoNumero.Desconectado)
        {
            return new ResultadoDeNumero(null, "status", "Desconecte o número antes de remover.");
        }

        if (await db.MensagensDeWhatsapp.AnyAsync(m => m.NumeroId == id, ct) || await db.ConversasDeWhatsapp.AnyAsync(c => c.NumeroId == id, ct))
        {
            return new ResultadoDeNumero(null, "id", "Esse número tem mensagens no histórico e não pode ser removido.");
        }

        db.NumerosDeWhatsapp.Remove(numero);
        await db.SaveChangesAsync(ct);
        return new ResultadoDeNumero(Mapear(numero));
    }

    private async Task<ResultadoDeNumero> GravarStatusAsync(NumeroDeWhatsapp numero, StatusDoNumero status, CancellationToken ct)
    {
        numero.Status = status;
        numero.AtualizadoEm = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // O worker pode ter mexido no mesmo número ao mesmo tempo (ele reenvia o QR assim que é chamado). Se o número já ficou
            // como se pediu, está tudo certo; só é conflito se ficou diferente.
            await db.Entry(numero).ReloadAsync(ct);
            if (numero.Status != status)
            {
                return new ResultadoDeNumero(null, Conflito: true);
            }
        }

        eventos.Publicar(EmpresaId, new EventoDeWhatsapp("status", numero.Id, status.ToString()));
        return new ResultadoDeNumero(Mapear(numero));
    }

    private static NumeroDeWhatsappDto Mapear(NumeroDeWhatsapp n) => new(n.Id, n.Apelido, n.Telefone, n.Status.ToString(), n.LimiteDiario);
}
