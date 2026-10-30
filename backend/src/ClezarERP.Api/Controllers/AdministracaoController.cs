using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

public sealed record EmpresaRequest(string Nome, bool Ativa = true);

public sealed record CriarUsuarioRequest(
    string Nome,
    string Login,
    string SenhaTemporaria,
    IReadOnlyList<Guid> EmpresaIds);

public sealed record AtualizarUsuarioRequest(
    string Nome,
    bool Ativo,
    IReadOnlyList<Guid> EmpresaIds);

public sealed record RedefinirSenhaRequest(string SenhaTemporaria);

[ApiController]
[Route("api/admin")]
[Authorize(Policy = PoliticasDeSeguranca.Administrador)]
public sealed class AdministracaoController(IAdministracaoService admin) : ControllerBase
{
    [HttpGet("empresas")]
    public async Task<PaginaDeResultado<EmpresaDto>> ListarEmpresas([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await admin.ListarEmpresasAsync(consulta.ParaParametros(), ct);

    [HttpPost("empresas")]
    [Idempotente]
    public async Task<ActionResult<EmpresaDto>> CriarEmpresa(EmpresaRequest request, CancellationToken ct) =>
        Ok(await admin.CriarEmpresaAsync(request.Nome, ct));

    [HttpPut("empresas/{id:guid}")]
    public async Task<ActionResult<EmpresaDto>> AtualizarEmpresa(Guid id, EmpresaRequest request, CancellationToken ct) =>
        Responder(await admin.AtualizarEmpresaAsync(id, request.Nome, request.Ativa, ct));

    [HttpGet("usuarios")]
    public async Task<PaginaDeResultado<UsuarioDto>> ListarUsuarios([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await admin.ListarUsuariosAsync(consulta.ParaParametros(), ct);

    [HttpPost("usuarios")]
    [Idempotente]
    public async Task<ActionResult<UsuarioDto>> CriarUsuario(CriarUsuarioRequest request, CancellationToken ct) =>
        Responder(await admin.CriarUsuarioAsync(request.Nome, request.Login, request.SenhaTemporaria, request.EmpresaIds, ct));

    [HttpPut("usuarios/{id:guid}")]
    public async Task<ActionResult<UsuarioDto>> AtualizarUsuario(Guid id, AtualizarUsuarioRequest request, CancellationToken ct) =>
        Responder(await admin.AtualizarUsuarioAsync(id, request.Nome, request.Ativo, request.EmpresaIds, ct));

    [HttpPost("usuarios/{id:guid}/senha-temporaria")]
    public async Task<ActionResult<UsuarioDto>> RedefinirSenha(Guid id, RedefinirSenhaRequest request, CancellationToken ct) =>
        Responder(await admin.RedefinirSenhaAsync(id, request.SenhaTemporaria, ct));

    private ActionResult<T> Responder<T>(ResultadoAdmin<T> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaAdmin.NaoEncontrado => NotFound(),
                FalhaAdmin.LoginEmUso => Problem(title: "Login já em uso.", statusCode: StatusCodes.Status409Conflict),
                FalhaAdmin.SenhaFraca => Problem(title: "Senha temporária fraca.", statusCode: StatusCodes.Status400BadRequest),
                _ => Problem(title: "Empresa inválida.", statusCode: StatusCodes.Status400BadRequest),
            };
}
