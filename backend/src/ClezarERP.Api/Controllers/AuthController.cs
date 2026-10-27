using System.ComponentModel.DataAnnotations;
using ClezarERP.Api.Seguranca;
using ClezarERP.Application.Abstractions;
using ClezarERP.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ClezarERP.Api.Controllers;

public sealed record LoginRequest([Required, StringLength(100)] string Login, [Required, StringLength(200)] string Senha);

public sealed record RefreshRequest([Required, StringLength(200)] string RefreshToken);

public sealed record TrocarSenhaRequest(
    [Required, StringLength(200)] string SenhaAtual,
    [Required, StringLength(200)] string NovaSenha);

public sealed record TrocarEmpresaRequest([Required] Guid EmpresaId);

[ApiController]
[Route("api/auth")]
public sealed class AuthController(IAuthService auth, ITenantContext tenant) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(PoliticasDeSeguranca.LimiteAuth)]
    public async Task<ActionResult<SessaoAutenticada>> Login(LoginRequest request, CancellationToken ct) =>
        Responder(await auth.LoginAsync(request.Login, request.Senha, ct));

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting(PoliticasDeSeguranca.LimiteAuth)]
    public async Task<ActionResult<SessaoAutenticada>> Refresh(RefreshRequest request, CancellationToken ct) =>
        Responder(await auth.RenovarAsync(request.RefreshToken, ct));

    [HttpPost("logout")]
    [AllowAnonymous]
    [EnableRateLimiting(PoliticasDeSeguranca.LimiteAuth)]
    public async Task<IActionResult> Logout(RefreshRequest request, CancellationToken ct)
    {
        await auth.LogoutAsync(request.RefreshToken, ct);
        return NoContent();
    }

    [HttpPost("trocar-senha")]
    [Authorize(Policy = PoliticasDeSeguranca.ApenasAutenticado)]
    public async Task<ActionResult<SessaoAutenticada>> TrocarSenha(TrocarSenhaRequest request, CancellationToken ct) =>
        tenant.UsuarioId is { } usuario
            ? Responder(await auth.TrocarSenhaAsync(usuario, request.SenhaAtual, request.NovaSenha, ct))
            : Unauthorized();

    [HttpPost("empresa")]
    public async Task<ActionResult<SessaoAutenticada>> TrocarEmpresa(TrocarEmpresaRequest request, CancellationToken ct) =>
        tenant.UsuarioId is { } usuario
            ? Responder(await auth.TrocarEmpresaAsync(usuario, request.EmpresaId, ct))
            : Unauthorized();

    private ActionResult<SessaoAutenticada> Responder(ResultadoAuth<SessaoAutenticada> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaAuth.SenhaFraca => Problem(
                    title: $"A nova senha deve ter ao menos {PoliticaDeSenha.TamanhoMinimo} caracteres, com letras e números, e não conter o login.",
                    statusCode: StatusCodes.Status400BadRequest),
                FalhaAuth.EmpresaNaoPermitida => Forbid(),
                _ => Problem(title: "Credenciais inválidas.", statusCode: StatusCodes.Status401Unauthorized),
            };
}
