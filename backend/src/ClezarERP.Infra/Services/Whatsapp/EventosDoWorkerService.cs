using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>
/// Recebe o que o worker conta (QR, número pronto, desconexão, resultado de cada envio), grava o estado e avisa as telas ligadas.
/// O QR só passa por aqui: é repassado aos eventos ao vivo e nunca gravado nem logado.
/// </summary>
public sealed class EventosDoWorkerService(
    ClezarDbContext db,
    IPublicadorDeEventosDeWhatsapp publicador,
    IDespachanteDeWhatsapp despachante,
    TimeProvider relogio) : IEventosDoWorkerService
{
    public async Task<ResultadoDoEvento> ReceberAsync(EventoDoWorkerRequest evento, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(evento);

        var numero = await db.NumerosDeWhatsapp.FirstOrDefaultAsync(n => n.Id == evento.NumeroId, ct);
        if (numero is null)
        {
            return new ResultadoDoEvento(false, NaoEncontrado: true);
        }

        switch (evento.Tipo)
        {
            case "qr":
                if (string.IsNullOrWhiteSpace(evento.Dados))
                {
                    return new ResultadoDoEvento(false, Erro: "O QR code veio vazio.");
                }

                await MudarStatusAsync(evento.EmpresaId, numero, StatusDoNumero.AguardandoQr, null, ct);
                publicador.Publicar(evento.EmpresaId, new EventoDeWhatsapp("qr", numero.Id, evento.Dados));
                return new ResultadoDoEvento(true);

            case "pronto":
                await MudarStatusAsync(evento.EmpresaId, numero, StatusDoNumero.Conectado, SoDigitos(evento.Dados), ct);
                await despachante.DespacharAsync(numero.Id, ct);
                return new ResultadoDoEvento(true);

            case "desconectado":
                await MudarStatusAsync(evento.EmpresaId, numero, StatusDoNumero.Desconectado, null, ct);
                return new ResultadoDoEvento(true);

            case "enviada" or "falhou" or "parcial":
                return await ReceberResultadoDeEnvioAsync(evento, numero, ct);

            default:
                return new ResultadoDoEvento(false, Erro: "Tipo de evento desconhecido.");
        }
    }

    private async Task<ResultadoDoEvento> ReceberResultadoDeEnvioAsync(EventoDoWorkerRequest evento, NumeroDeWhatsapp numero, CancellationToken ct)
    {
        var mensagem = evento.MensagemId is { } id
            ? await db.MensagensDeWhatsapp.FirstOrDefaultAsync(m => m.Id == id && m.NumeroId == numero.Id, ct)
            : null;
        // Mensagem desconhecida de um número conhecido: aceita e ignora. Responder "não encontrado" faria o worker apagar a sessão do número.
        // Ele também repete avisos (a resposta se perdeu): quem já terminou não muda, e um "falhou" repetido não gasta outra tentativa.
        if (mensagem is null
            || mensagem.Status is StatusDaMensagem.Enviada or StatusDaMensagem.Falhou
            || (evento.Tipo == "falhou" && mensagem.Status != StatusDaMensagem.Enviando))
        {
            return new ResultadoDoEvento(true);
        }

        var agora = relogio.GetUtcNow().UtcDateTime;
        if (evento.Tipo == "enviada")
        {
            mensagem.Status = StatusDaMensagem.Enviada;
            mensagem.EnviadaEm = agora;
            mensagem.Erro = null;
        }
        else
        {
            var motivo = string.IsNullOrWhiteSpace(evento.Dados) ? "O envio falhou." : evento.Dados;
            if (evento.Tipo == "parcial")
            {
                // O que já chegou ao cliente não se repete: sem nova tentativa.
                mensagem.Tentativas++;
                mensagem.Status = StatusDaMensagem.Falhou;
                mensagem.Erro = motivo.Length > 300 ? motivo[..300] : motivo;
            }
            else if (await AnteriorEsperandoAsync(mensagem, ct) is { } anterior)
            {
                // Não saiu porque a anterior do mesmo contato não saiu: espera junto com ela, sem gastar tentativa.
                mensagem.Status = StatusDaMensagem.Pendente;
                mensagem.Erro = null;
                mensagem.EnviarApos = anterior;
            }
            else
            {
                DespachanteDeWhatsapp.RegistrarFalha(mensagem, motivo, agora);
            }
        }

        await db.SaveChangesAsync(ct);
        publicador.Publicar(evento.EmpresaId, new EventoDeWhatsapp("mensagem", numero.Id, DadosDaMensagem(mensagem)));
        await despachante.DespacharAsync(numero.Id, ct);
        return new ResultadoDoEvento(true);
    }

    private Task<DateTime?> AnteriorEsperandoAsync(MensagemDeWhatsapp mensagem, CancellationToken ct) =>
        db.MensagensDeWhatsapp
            .Where(a => a.NumeroId == mensagem.NumeroId && a.Destino == mensagem.Destino && a.CriadoEm < mensagem.CriadoEm
                && a.Status == StatusDaMensagem.Pendente)
            .OrderBy(a => a.CriadoEm)
            .Select(a => (DateTime?)a.EnviarApos)
            .FirstOrDefaultAsync(ct);

    /// <summary>O que a tela precisa para avisar da mensagem (JSON em texto): qual, como ficou, para quem e por quê.</summary>
    private static string DadosDaMensagem(MensagemDeWhatsapp m) =>
        System.Text.Json.JsonSerializer.Serialize(new { id = m.Id, status = m.Status.ToString(), destino = m.Destino, erro = m.Erro }, System.Text.Json.JsonSerializerOptions.Web);

    private async Task MudarStatusAsync(Guid empresaId, NumeroDeWhatsapp numero, StatusDoNumero status, string? telefone, CancellationToken ct)
    {
        var mudouTelefone = telefone is not null && telefone != numero.Telefone;
        if (numero.Status == status && !mudouTelefone)
        {
            return;
        }

        numero.Status = status;
        if (telefone is not null)
        {
            numero.Telefone = telefone;
        }

        await db.SaveChangesAsync(ct);
        publicador.Publicar(empresaId, new EventoDeWhatsapp("status", numero.Id, status.ToString()));
    }

    private static string? SoDigitos(string? texto)
    {
        var digitos = new string((texto ?? string.Empty).Where(char.IsAsciiDigit).ToArray());
        return digitos.Length is >= 10 and <= 20 ? digitos : null;
    }
}
