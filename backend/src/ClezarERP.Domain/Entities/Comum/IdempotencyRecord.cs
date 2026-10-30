namespace ClezarERP.Domain.Entities.Comum;

/// <summary>Resposta guardada para uma chave de idempotência, por usuário. Sem <see cref="StatusCode"/> = ainda em andamento.</summary>
public class IdempotencyRecord : EntidadeBase
{
    public Guid UsuarioId { get; set; }

    public Guid? EmpresaId { get; set; }

    public string Chave { get; set; } = "";

    public string HashRequisicao { get; set; } = "";

    public int? StatusCode { get; set; }

    public string? Corpo { get; set; }
}
