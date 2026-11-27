using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Whatsapp.Conversas;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>A caixa de entrada do WhatsApp: conversas, mensagens, respostas e o cliente ou revendedor de cada contato (ADR 0019).</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/whatsapp/conversas")]
public sealed class ConversasDeWhatsappController(IConversasDeWhatsappService conversas) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<ConversaDto>> Listar([FromQuery] string? busca, CancellationToken ct) => await conversas.ListarAsync(busca, ct);

    [HttpGet("{id:guid}/mensagens")]
    public async Task<ActionResult<IReadOnlyList<BalaoDaConversaDto>>> Mensagens(Guid id, CancellationToken ct)
    {
        var resultado = await conversas.MensagensAsync(id, ct);
        return resultado.Sucesso ? Ok(resultado.Valor) : NotFound();
    }

    [HttpPost("{id:guid}/mensagens")]
    public async Task<ActionResult<BalaoDaConversaDto>> Responder(Guid id, RespostaNaConversaRequest dados, CancellationToken ct)
    {
        var resultado = await conversas.ResponderAsync(id, dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Falha(resultado);
    }

    [HttpPost("{id:guid}/lida")]
    public async Task<ActionResult<ConversaDto>> MarcarLida(Guid id, CancellationToken ct)
    {
        var resultado = await conversas.MarcarLidaAsync(id, ct);
        return resultado.Sucesso ? Ok(resultado.Valor) : Falha(resultado);
    }

    [HttpPut("{id:guid}/cliente")]
    public async Task<ActionResult<ConversaDto>> VincularCliente(Guid id, ClienteDaConversaRequest dados, CancellationToken ct)
    {
        var resultado = await conversas.VincularClienteAsync(id, dados, ct);
        return resultado.Sucesso ? Ok(resultado.Valor) : Falha(resultado);
    }

    [HttpPut("{id:guid}/revendedor")]
    public async Task<ActionResult<ConversaDto>> VincularRevendedor(Guid id, RevendedorDaConversaRequest dados, CancellationToken ct)
    {
        var resultado = await conversas.VincularRevendedorAsync(id, dados, ct);
        return resultado.Sucesso ? Ok(resultado.Valor) : Falha(resultado);
    }

    private ActionResult Falha<T>(ResultadoDeConversa<T> resultado)
        where T : class
    {
        if (resultado.NaoEncontrado)
        {
            return NotFound();
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
