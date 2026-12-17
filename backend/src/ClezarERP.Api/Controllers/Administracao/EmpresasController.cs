using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Identidade.Administracao;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Administracao;

/// <summary>As empresas do usuário logado: listar, ver e editar. Criar e desativar ficam em <c>/api/admin/empresas</c>.</summary>
[ApiController]
[Route("api/administracao/minha-empresa")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class EmpresasController(IMinhasEmpresasService empresas, ITenantContext tenant) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PaginaDeResultado<EmpresaDto>>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        tenant.UsuarioId is { } usuario ? await empresas.ListarMinhasAsync(usuario, consulta.ParaParametros(), ct) : Unauthorized();

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EmpresaDto>> Obter(Guid id, CancellationToken ct) =>
        tenant.UsuarioId is { } usuario ? Responder(await empresas.ObterMinhaAsync(usuario, id, ct)) : Unauthorized();

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<EmpresaDto>> Atualizar(Guid id, EmpresaRequest request, CancellationToken ct)
    {
        if (tenant.UsuarioId is not { } usuario)
        {
            return Unauthorized();
        }

        return request.Versao is { } versao
            ? Responder(await empresas.AtualizarMinhaAsync(usuario, id, request.ParaDados(), versao, ct))
            : Problem(title: "Não foi possível salvar. Abra o cadastro de novo e repita a alteração.", statusCode: StatusCodes.Status400BadRequest);
    }

    private ActionResult<EmpresaDto> Responder(ResultadoAdmin<EmpresaDto> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaAdmin.LogoInvalida => Problem(title: "Logo inválida: use JPEG, PNG ou WebP de até 512 KB.", statusCode: StatusCodes.Status400BadRequest),
        _ => NotFound(),
    };
}
