using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Mensagens;
using ClezarERP.Application.Whatsapp.Numeros;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Os números de WhatsApp da empresa, a fila de mensagens e os eventos ao vivo (QR code, status). ADR 0018.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/whatsapp")]
public sealed class WhatsappController(
    INumerosDeWhatsappService numeros,
    IFilaDeWhatsappService fila,
    IOuvinteDeEventosDeWhatsapp ouvinte,
    ITenantContext tenant) : ControllerBase
{
    [HttpGet("numeros")]
    public async Task<IReadOnlyList<NumeroDeWhatsappDto>> ListarNumeros(CancellationToken ct) => await numeros.ListarAsync(ct);

    [HttpPost("numeros")]
    public async Task<ActionResult<NumeroDeWhatsappDto>> CriarNumero(NumeroDeWhatsappRequest dados, CancellationToken ct) =>
        Responder(await numeros.CriarAsync(dados, ct), criado: true);

    [HttpPost("numeros/{id:guid}/conectar")]
    public async Task<ActionResult<NumeroDeWhatsappDto>> Conectar(Guid id, CancellationToken ct) => Responder(await numeros.ConectarAsync(id, ct));

    [HttpPost("numeros/{id:guid}/desconectar")]
    public async Task<ActionResult<NumeroDeWhatsappDto>> Desconectar(Guid id, CancellationToken ct) => Responder(await numeros.DesconectarAsync(id, ct));

    [HttpDelete("numeros/{id:guid}")]
    public async Task<IActionResult> Remover(Guid id, CancellationToken ct)
    {
        var resposta = Responder(await numeros.RemoverAsync(id, ct));
        return resposta.Result is OkObjectResult ? NoContent() : resposta.Result!;
    }

    [HttpGet("mensagens")]
    public async Task<IReadOnlyList<MensagemDeWhatsappDto>> ListarMensagens([FromQuery] Guid? numeroId, CancellationToken ct) =>
        await fila.ListarAsync(numeroId, ct);

    [HttpPost("mensagens")]
    public async Task<ActionResult<MensagemDeWhatsappDto>> Enfileirar(MensagemDeWhatsappRequest dados, CancellationToken ct)
    {
        var resultado = await fila.EnfileirarAsync(dados, ct);
        if (resultado.Sucesso)
        {
            return StatusCode(StatusCodes.Status201Created, resultado.Valor);
        }

        if (resultado.NaoEncontrado)
        {
            return NotFound();
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }

    /// <summary>Eventos ao vivo da empresa (SSE): o cliente só ouve. O QR code só viaja por aqui, nunca é gravado.</summary>
    [HttpGet("eventos")]
    public async Task Eventos(CancellationToken ct)
    {
        Response.Headers.ContentType = "text/event-stream";
        Response.Headers.CacheControl = "no-cache";
        await Response.Body.FlushAsync(ct);

        var empresaId = tenant.EmpresaId ?? throw new InvalidOperationException("Sem empresa na sessão.");
        try
        {
            await foreach (var evento in ouvinte.OuvirAsync(empresaId, ct))
            {
                await Response.WriteAsync($"event: {evento.Tipo}\ndata: {System.Text.Json.JsonSerializer.Serialize(evento, System.Text.Json.JsonSerializerOptions.Web)}\n\n", ct);
                await Response.Body.FlushAsync(ct);
            }
        }
        catch (OperationCanceledException)
        {
            // O desktop fechou a conexão: fim normal.
        }
    }

    private ActionResult<NumeroDeWhatsappDto> Responder(ResultadoDeNumero resultado, bool criado = false)
    {
        if (resultado.Sucesso)
        {
            return criado ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Ok(resultado.Valor);
        }

        if (resultado.NaoEncontrado)
        {
            return NotFound();
        }

        if (resultado.Conflito)
        {
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "O número mudou enquanto você mexia nele. Abra de novo e tente outra vez.");
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
