using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Comum;

/// <summary>Último número usado por empresa e tipo de documento. Só é alterada pelo serviço de numeração.</summary>
public class SequenciaNumeracao : EntidadeTenant
{
    public string Tipo { get; set; } = "";

    public long Ultimo { get; set; }
}

/// <summary>
/// Documento com número sequencial por empresa. O banco garante a unicidade de (empresa, número)
/// por convenção do <c>ClezarDbContext</c>.
/// </summary>
public interface IEntidadeNumerada
{
    long Numero { get; set; }
}
