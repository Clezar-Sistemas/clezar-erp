namespace ClezarERP.Application.Abstractions;

/// <summary>Empresa e usuário da requisição atual. Nunca vêm do corpo da requisição, só da sessão autenticada.</summary>
public interface ITenantContext
{
    Guid? EmpresaId { get; }

    Guid? UsuarioId { get; }
}

public static class ClaimsDoSistema
{
    public const string EmpresaId = "empresa_id";
}
