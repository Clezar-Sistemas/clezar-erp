using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Identidade;

/// <summary>
/// Escolhas pessoais do usuário que o seguem de um computador para outro (valem em qualquer empresa dele).
/// Hoje, só os atalhos de teclado; novas escolhas entram como novas colunas.
/// </summary>
public class PreferenciasDoUsuario : EntidadeBase
{
    public Guid UsuarioId { get; set; }

    public Usuario Usuario { get; set; } = null!;

    /// <summary>JSON com os atalhos trocados pelo usuário, por sistema (mac e windows). Vazio: vale o padrão do app.</summary>
    public string Atalhos { get; set; } = "{}";
}
