using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Identidade.Preferencias;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Escolhas pessoais de quem está logado. Seguem o usuário para qualquer computador e empresa.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ApenasAutenticado)]
[Route("api/conta")]
public sealed class ContaController(IPreferenciasDoUsuarioService preferencias, ITenantContext tenant) : ControllerBase
{
    [HttpGet("atalhos")]
    public async Task<ActionResult<AtalhosDoUsuarioDto>> ObterAtalhos(CancellationToken ct) =>
        tenant.UsuarioId is { } usuario ? await preferencias.ObterAtalhosAsync(usuario, ct) : Unauthorized();

    [HttpPut("atalhos")]
    public async Task<ActionResult<AtalhosDoUsuarioDto>> SalvarAtalhos(AtalhosDoUsuarioDto atalhos, CancellationToken ct)
    {
        if (tenant.UsuarioId is not { } usuario)
        {
            return Unauthorized();
        }

        var salvo = await preferencias.SalvarAtalhosAsync(usuario, atalhos, ct);
        return salvo is null ? Problem(statusCode: StatusCodes.Status400BadRequest, title: "Algum atalho está fora do formato.") : Ok(salvo);
    }
}
