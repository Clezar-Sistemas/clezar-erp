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

public interface IAdministracaoService
{
    Task<PaginaDeResultado<EmpresaDto>> ListarEmpresasAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<EmpresaDto> CriarEmpresaAsync(string nome, CancellationToken ct);

    Task<ResultadoAdmin<EmpresaDto>> AtualizarEmpresaAsync(Guid id, string nome, bool ativa, CancellationToken ct);

    Task<PaginaDeResultado<UsuarioDto>> ListarUsuariosAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> CriarUsuarioAsync(
        string nome, string login, string senhaTemporaria, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> AtualizarUsuarioAsync(
        Guid id, string nome, bool ativo, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct);

    Task<ResultadoAdmin<UsuarioDto>> RedefinirSenhaAsync(Guid id, string senhaTemporaria, CancellationToken ct);
}
