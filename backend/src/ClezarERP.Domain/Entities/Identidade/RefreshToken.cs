using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Identidade;

/// <summary>Refresh token com rotação. Só o hash do token é guardado.</summary>
public class RefreshToken : EntidadeBase
{
    public Guid UsuarioId { get; set; }

    public Usuario Usuario { get; set; } = null!;

    /// <summary>Todos os tokens de uma mesma sessão compartilham a família; reuso de token revoga a família.</summary>
    public Guid FamiliaId { get; set; }

    public string TokenHash { get; set; } = "";

    public DateTime ExpiraEm { get; set; }

    public DateTime? RevogadoEm { get; set; }

    public Guid? SubstituidoPorId { get; set; }

    /// <summary>Empresa escolhida na sessão; é preservada na renovação do token.</summary>
    public Guid? EmpresaAtivaId { get; set; }
}
