using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Identidade.Administracao;

public sealed record EmpresaDto(Guid Id, string Nome, bool Ativo, uint Versao, string? LogoUrl, string? Cor, string? Whatsapp, string? Instagram, string? Endereco);

/// <summary>
/// O que se edita numa empresa. <c>LogoBase64</c> (JPEG, PNG ou WebP, até 512 KB) nulo mantém a logo atual e vazio a remove; os
/// outros opcionais, vazios, ficam sem valor.
/// </summary>
public sealed record DadosDaEmpresa(string Nome, string? Cor = null, string? LogoBase64 = null, string? Whatsapp = null, string? Instagram = null, string? Endereco = null);

public sealed record UsuarioDto(Guid Id, string Nome, string Login, bool Ativo, bool Administrador, IReadOnlyList<Guid> EmpresaIds, uint Versao);

public enum FalhaAdmin
{
    NaoEncontrado,
    LoginEmUso,
    SenhaFraca,
    EmpresaInvalida,
    LogoInvalida,

    /// <summary>Conta de administrador não tem empresa e não pode ser desativada por aqui (evita ficar sem acesso à administração).</summary>
    UsuarioAdministrador,
}

public sealed record ResultadoAdmin<T>(T? Valor, FalhaAdmin? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoAdmin
{
    public static ResultadoAdmin<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoAdmin<T> Erro<T>(FalhaAdmin falha) => new(default, falha);
}

/// <summary>Cadastro de empresas, feito pela administração da plataforma (o administrador não usa o sistema em si).</summary>
public interface IEmpresasAdminService
{
    Task<PaginaDeResultado<EmpresaDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> CriarAsync(DadosDaEmpresa dados, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> AtualizarAsync(Guid id, DadosDaEmpresa dados, uint versao, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}

/// <summary>
/// As empresas do próprio usuário (Configurações → Cadastro de empresa): ele vê e edita só as que tem vínculo, e não cria nem
/// desativa (isso é da administração). Empresa sem vínculo, ou desativada, responde como inexistente.
/// </summary>
public interface IMinhasEmpresasService
{
    Task<PaginaDeResultado<EmpresaDto>> ListarMinhasAsync(Guid usuarioId, ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> ObterMinhaAsync(Guid usuarioId, Guid id, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> AtualizarMinhaAsync(Guid usuarioId, Guid id, DadosDaEmpresa dados, uint versao, CancellationToken ct);
}

/// <summary>Usuários e acessos, geridos pelo administrador global.</summary>
public interface IUsuariosAdminService
{
    Task<PaginaDeResultado<UsuarioDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> CriarAsync(
        string nome, string login, string senhaTemporaria, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> AtualizarAsync(
        Guid id, string nome, IReadOnlyCollection<Guid> empresaIds, uint versao, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> RedefinirSenhaAsync(Guid id, string senhaTemporaria, CancellationToken ct);
}
