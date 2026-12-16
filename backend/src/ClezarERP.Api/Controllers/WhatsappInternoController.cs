using System.Security.Cryptography;
using System.Text;
using ClezarERP.Api.Infraestrutura.Whatsapp;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Worker;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace ClezarERP.Api.Controllers;

/// <summary>
/// Onde o worker do WhatsApp conta o que aconteceu (ADR 0018). Não é para usuários: não tem sessão, só o segredo compartilhado, e a
/// empresa vem do corpo porque quem manda é o worker de confiança, nunca o desktop.
/// </summary>
[ApiController]
[AllowAnonymous]
[ApiExplorerSettings(IgnoreApi = true)] // rota entre servidores: fora do contrato que o desktop consome
[Route("api/interno/whatsapp")]
public sealed class WhatsappInternoController(
    IEventosDoWorkerService eventos,
    IRecebimentoDeMensagensService mensagens,
    IEmpresaDoProcesso empresaDoProcesso,
    IOptions<WhatsappWorkerOptions> opcoes) : ControllerBase
{
    [HttpPost("eventos")]
    public Task<IActionResult> ReceberEvento(EventoDoWorkerRequest evento, CancellationToken ct) =>
        ReceberAsync(evento.EmpresaId, () => eventos.ReceberAsync(evento, ct));

    /// <summary>Uma mensagem que passou pelo número (ADR 0019). A foto vem junto, em base64.</summary>
    [HttpPost("mensagens")]
    public Task<IActionResult> ReceberMensagem(MensagemDoWorkerRequest mensagem, CancellationToken ct) =>
        ReceberAsync(mensagem.EmpresaId, () => mensagens.ReceberAsync(mensagem, ct));

    private async Task<IActionResult> ReceberAsync(Guid empresaId, Func<Task<ResultadoDoEvento>> receber)
    {
        // Sem configuração não há o que fazer agora. Não pode ser 404: o worker entenderia "número apagado" e descartaria a sessão.
        if (!opcoes.Value.Configurado)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        if (!SegredoConfere())
        {
            return Unauthorized();
        }

        empresaDoProcesso.Definir(empresaId);
        var resultado = await receber();
        if (resultado.Ok)
        {
            return NoContent();
        }

        return resultado.NaoEncontrado ? NotFound() : Problem(statusCode: StatusCodes.Status400BadRequest, title: resultado.Erro);
    }

    private bool SegredoConfere()
    {
        var recebido = Encoding.UTF8.GetBytes(Request.Headers[WhatsappWorkerOptions.CabecalhoDoSegredo].ToString());
        var esperado = Encoding.UTF8.GetBytes(opcoes.Value.Segredo);
        return CryptographicOperations.FixedTimeEquals(recebido, esperado);
    }
}
