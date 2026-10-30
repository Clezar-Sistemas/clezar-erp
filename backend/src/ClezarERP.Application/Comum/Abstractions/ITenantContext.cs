namespace ClezarERP.Application.Comum.Abstractions;

/// <summary>Empresa e usuário da requisição atual. Nunca vêm do corpo da requisição, só da sessão autenticada.</summary>
public interface ITenantContext
{
    Guid? EmpresaId { get; }

    Guid? UsuarioId { get; }
}

public static class ClaimsDoSistema
{
    public const string UsuarioId = "sub";

    public const string EmpresaId = "empresa_id";

    public const string Administrador = "adm";

    /// <summary>Presente enquanto o usuário ainda precisa trocar a senha temporária.</summary>
    public const string TrocarSenha = "trocar_senha";
}
