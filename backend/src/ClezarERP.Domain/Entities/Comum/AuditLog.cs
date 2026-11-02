namespace ClezarERP.Domain.Entities.Comum;

/// <summary>Registro imutável de uma alteração. <see cref="EmpresaId"/> é nulo para operações de sistema (sem empresa na sessão).</summary>
public class AuditLog : EntidadeBase
{
    public Guid? EmpresaId { get; set; }

    public Guid? UsuarioId { get; set; }

    public string Entidade { get; set; } = "";

    public string EntidadeId { get; set; } = "";

    /// <summary>Criado, Alterado ou Excluido.</summary>
    public string Acao { get; set; } = "";

    /// <summary>JSON: valores novos (criado), antes/depois por campo (alterado) ou valores finais (excluído).</summary>
    public string Alteracoes { get; set; } = "{}";
}
