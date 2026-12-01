namespace ClezarERP.Application.Identidade.Auth;

public sealed class JwtOptions
{
    public const string Secao = "Jwt";

    public string Key { get; set; } = "";

    public string Issuer { get; set; } = "clezar-erp";

    public string Audience { get; set; } = "clezar-erp";

    public int AccessMinutos { get; set; } = 10;

    public int RefreshDias { get; set; } = 30;
}

public sealed record EmpresaResumo(Guid Id, string Nome, string? LogoUrl, string? Cor);

public sealed record SessaoAutenticada(
    string AccessToken,
    string RefreshToken,
    int ExpiraEmSegundos,
    bool DeveTrocarSenha,
    bool Administrador,
    string UsuarioNome,
    string UsuarioLogin,
    Guid? EmpresaAtivaId,
    IReadOnlyList<EmpresaResumo> Empresas);

public enum FalhaAuth
{
    CredenciaisInvalidas,
    SenhaFraca,
    EmpresaNaoPermitida,
    TokenInvalido,
}

/// <summary>Resultado sem exceções para fluxos esperados de autenticação.</summary>
public sealed record ResultadoAuth<T>(T? Valor, FalhaAuth? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class Resultado
{
    public static ResultadoAuth<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoAuth<T> Erro<T>(FalhaAuth falha) => new(default, falha);
}

public interface IAuthService
{
    Task<ResultadoAuth<SessaoAutenticada>> LoginAsync(string login, string senha, CancellationToken ct);

    Task<ResultadoAuth<SessaoAutenticada>> RenovarAsync(string refreshToken, CancellationToken ct);

    Task LogoutAsync(string refreshToken, CancellationToken ct);

    Task<ResultadoAuth<SessaoAutenticada>> TrocarSenhaAsync(Guid usuarioId, string senhaAtual, string novaSenha, CancellationToken ct);

    Task<ResultadoAuth<SessaoAutenticada>> TrocarEmpresaAsync(Guid usuarioId, Guid empresaId, CancellationToken ct);
}

public static class PoliticaDeSenha
{
    public const int TamanhoMinimo = 10;

    public static bool Atende(string senha, string login) =>
        senha.Length >= TamanhoMinimo
        && senha.Any(char.IsLetter)
        && senha.Any(char.IsDigit)
        && !senha.Contains(login, StringComparison.OrdinalIgnoreCase);
}
