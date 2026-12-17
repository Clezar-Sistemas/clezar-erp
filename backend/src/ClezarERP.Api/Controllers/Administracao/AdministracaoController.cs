using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Administracao;

/// <summary>
/// `Versao` é obrigatória ao atualizar (concorrência otimista) e ignorada ao criar. `LogoBase64` nulo mantém a logo; vazio a remove. `Cor` ("#rrggbb") vazia volta à cor padrão.
/// </summary>
public sealed record EmpresaRequest(string Nome, uint? Versao = null, string? LogoBase64 = null, string? Cor = null, string? Whatsapp = null, string? Instagram = null, string? Endereco = null)
{
    public DadosDaEmpresa ParaDados() => new(Nome, Cor, LogoBase64, Whatsapp, Instagram, Endereco);
}

public sealed record CriarUsuarioRequest(
    string Nome,
    string Login,
    string SenhaTemporaria,
    IReadOnlyList<Guid> EmpresaIds);

public sealed record AtualizarUsuarioRequest(
    string Nome,
    IReadOnlyList<Guid> EmpresaIds,
    uint? Versao = null);

public sealed record RedefinirSenhaRequest(string SenhaTemporaria);

[ApiController]
[Route("api/administracao")]
[Authorize(Policy = PoliticasDeSeguranca.Administrador)]
public sealed class AdministracaoController(IEmpresasAdminService empresas, IUsuariosAdminService usuarios) : ControllerBase
{
    [HttpGet("empresas")]
    public async Task<PaginaDeResultado<EmpresaDto>> ListarEmpresas([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await empresas.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("empresas/{id:guid}")]
    public async Task<ActionResult<EmpresaDto>> ObterEmpresa(Guid id, CancellationToken ct) => Responder(await empresas.ObterAsync(id, ct));

    [HttpPost("empresas")]
    [Idempotente]
    public async Task<ActionResult<EmpresaDto>> CriarEmpresa(EmpresaRequest request, CancellationToken ct) =>
        Responder(await empresas.CriarAsync(request.ParaDados(), ct));

    [HttpPut("empresas/{id:guid}")]
    public async Task<ActionResult<EmpresaDto>> AtualizarEmpresa(Guid id, EmpresaRequest request, CancellationToken ct) =>
        request.Versao is { } versao
            ? Responder(await empresas.AtualizarAsync(id, request.ParaDados(), versao, ct))
            : VersaoObrigatoria<EmpresaDto>();

    [HttpPost("empresas/{id:guid}/desativar")]
    public async Task<ActionResult<EmpresaDto>> DesativarEmpresa(Guid id, CancellationToken ct) => Responder(await empresas.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("empresas/{id:guid}/reativar")]
    public async Task<ActionResult<EmpresaDto>> ReativarEmpresa(Guid id, CancellationToken ct) => Responder(await empresas.AlterarSituacaoAsync(id, true, ct));

    [HttpGet("usuarios")]
    public async Task<PaginaDeResultado<UsuarioDto>> ListarUsuarios([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await usuarios.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("usuarios/{id:guid}")]
    public async Task<ActionResult<UsuarioDto>> ObterUsuario(Guid id, CancellationToken ct) => Responder(await usuarios.ObterAsync(id, ct));

    [HttpPost("usuarios")]
    [Idempotente]
    public async Task<ActionResult<UsuarioDto>> CriarUsuario(CriarUsuarioRequest request, CancellationToken ct) =>
        Responder(await usuarios.CriarAsync(request.Nome, request.Login, request.SenhaTemporaria, request.EmpresaIds, ct));

    [HttpPut("usuarios/{id:guid}")]
    public async Task<ActionResult<UsuarioDto>> AtualizarUsuario(Guid id, AtualizarUsuarioRequest request, CancellationToken ct) =>
        request.Versao is { } versao
            ? Responder(await usuarios.AtualizarAsync(id, request.Nome, request.EmpresaIds, versao, ct))
            : VersaoObrigatoria<UsuarioDto>();

    [HttpPost("usuarios/{id:guid}/desativar")]
    public async Task<ActionResult<UsuarioDto>> DesativarUsuario(Guid id, CancellationToken ct) => Responder(await usuarios.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("usuarios/{id:guid}/reativar")]
    public async Task<ActionResult<UsuarioDto>> ReativarUsuario(Guid id, CancellationToken ct) => Responder(await usuarios.AlterarSituacaoAsync(id, true, ct));

    [HttpPost("usuarios/{id:guid}/senha-temporaria")]
    public async Task<ActionResult<UsuarioDto>> RedefinirSenha(Guid id, RedefinirSenhaRequest request, CancellationToken ct) =>
        Responder(await usuarios.RedefinirSenhaAsync(id, request.SenhaTemporaria, ct));

    private ActionResult<T> VersaoObrigatoria<T>()
    {
        ModelState.AddModelError("versao", "Não foi possível salvar. Abra o cadastro de novo e repita a alteração.");
        return ValidationProblem(ModelState);
    }

    /// <summary>Erro com o nome do campo, para a tela mostrá-lo embaixo dele.</summary>
    private ActionResult ErroNoCampo(string campo, string mensagem, int status)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(statusCode: status, modelStateDictionary: ModelState);
    }

    private ActionResult<T> Responder<T>(ResultadoAdmin<T> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaAdmin.NaoEncontrado => NotFound(),
                FalhaAdmin.LogoInvalida => Problem(title: "Logo inválida: use JPEG, PNG ou WebP de até 512 KB.", statusCode: StatusCodes.Status400BadRequest),
                FalhaAdmin.LoginEmUso => ErroNoCampo("Login", "Login já em uso.", StatusCodes.Status409Conflict),
                FalhaAdmin.UsuarioAdministrador => Problem(title: "Conta de administrador não tem empresa e não pode ser desativada.", statusCode: StatusCodes.Status409Conflict),
                FalhaAdmin.SenhaFraca => ErroNoCampo("SenhaTemporaria", $"A senha precisa de ao menos {PoliticaDeSenha.TamanhoMinimo} caracteres, com letras e números, e sem o login.", StatusCodes.Status400BadRequest),
                _ => Problem(title: "Empresa inválida.", statusCode: StatusCodes.Status400BadRequest),
            };
}
