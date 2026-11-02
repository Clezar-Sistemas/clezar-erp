using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Identidade.Administracao;

public sealed record EmpresaDto(Guid Id, string Nome, bool Ativa);

public sealed record UsuarioDto(Guid Id, string Nome, string Login, bool Ativo, bool Administrador, IReadOnlyList<Guid> EmpresaIds);

public enum FalhaAdmin
{
    NaoEncontrado,
    LoginEmUso,
    SenhaFraca,
    EmpresaInvalida,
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

/// <summary>Cadastro de empresas, feito pelo administrador global.</summary>
public interface IEmpresasAdminService
{
    Task<PaginaDeResultado<EmpresaDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<EmpresaDto> CriarAsync(string nome, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> AtualizarAsync(Guid id, string nome, bool ativa, CancellationToken ct);
}

/// <summary>Usuários e acessos, geridos pelo administrador global.</summary>
public interface IUsuariosAdminService
{
    Task<PaginaDeResultado<UsuarioDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> CriarAsync(
        string nome, string login, string senhaTemporaria, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> AtualizarAsync(
        Guid id, string nome, bool ativo, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> RedefinirSenhaAsync(Guid id, string senhaTemporaria, CancellationToken ct);
}
