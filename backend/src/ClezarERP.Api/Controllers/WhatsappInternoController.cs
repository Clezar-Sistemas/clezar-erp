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
    IEmpresaDoProcesso empresaDoProcesso,
    IOptions<WhatsappWorkerOptions> opcoes) : ControllerBase
{
    [HttpPost("eventos")]
    public async Task<IActionResult> ReceberEvento(EventoDoWorkerRequest evento, CancellationToken ct)
    {
        // Sem segredo configurado, a rota nem existe.
        if (!opcoes.Value.Configurado)
        {
            return NotFound();
        }

        if (!SegredoConfere())
        {
            return Unauthorized();
        }

        empresaDoProcesso.Definir(evento.EmpresaId);
        var resultado = await eventos.ReceberAsync(evento, ct);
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
