using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Identidade.Foto;
using ClezarERP.Application.Identidade.Preferencias;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Escolhas pessoais de quem está logado. Seguem o usuário para qualquer computador e empresa.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ApenasAutenticado)]
[Route("api/conta")]
public sealed class ContaController(IPreferenciasDoUsuarioService preferencias, IFotoDoUsuarioService fotos, ITenantContext tenant) : ControllerBase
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

    [HttpPut("foto")]
    public async Task<ActionResult<FotoDoUsuarioDto>> TrocarFoto(ImagemRequest dados, CancellationToken ct) =>
        string.IsNullOrWhiteSpace(dados.DadosBase64)
            ? Problem(statusCode: StatusCodes.Status400BadRequest, title: "Escolha uma imagem.")
            : await GravarFoto(dados.DadosBase64, ct);

    [HttpDelete("foto")]
    public Task<ActionResult<FotoDoUsuarioDto>> RemoverFoto(CancellationToken ct) => GravarFoto("", ct);

    private async Task<ActionResult<FotoDoUsuarioDto>> GravarFoto(string dadosBase64, CancellationToken ct)
    {
        if (tenant.UsuarioId is not { } usuario)
        {
            return Unauthorized();
        }

        var foto = await fotos.TrocarAsync(usuario, dadosBase64, ct);
        return foto is null ? Problem(statusCode: StatusCodes.Status400BadRequest, title: "Envie uma imagem JPEG, PNG ou WebP de até 1 MB.") : Ok(foto);
    }
}
