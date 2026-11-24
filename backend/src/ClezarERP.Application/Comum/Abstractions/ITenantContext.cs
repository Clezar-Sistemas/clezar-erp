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

/// <summary>
/// Define a empresa de quem não tem sessão de usuário (o worker de WhatsApp chamando a API, a varredura da fila). Só vale para o escopo
/// atual, e o chamador é quem garante que a empresa é legítima (segredo do worker, ou a lista de empresas do banco).
/// </summary>
public interface IEmpresaDoProcesso
{
    void Definir(Guid empresaId);
}
