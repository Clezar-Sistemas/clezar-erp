namespace ClezarERP.Domain.Entities.Comum;

public abstract class EntidadeBase
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public DateTime CriadoEm { get; set; } = DateTime.UtcNow;

    public DateTime AtualizadoEm { get; set; } = DateTime.UtcNow;

    /// <summary>Token de concorrência otimista (mapeado para xmin no Postgres).</summary>
    public uint Version { get; set; }
}

/// <summary>Registro de negócio pertencente a uma empresa (tenant).</summary>
public abstract class EntidadeTenant : EntidadeBase
{
    public Guid EmpresaId { get; set; }
}
