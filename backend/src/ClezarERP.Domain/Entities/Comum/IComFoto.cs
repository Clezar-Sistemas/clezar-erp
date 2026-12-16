namespace ClezarERP.Domain.Entities.Comum;

/// <summary>Quem tem uma foto. Guarda só a chave do arquivo (ADR 0008).</summary>
public interface IComFoto
{
    string? FotoChave { get; set; }
}
