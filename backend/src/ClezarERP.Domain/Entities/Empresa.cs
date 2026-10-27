namespace ClezarERP.Domain.Entities;

public class Empresa : EntidadeBase
{
    public string Nome { get; set; } = "";

    public bool Ativa { get; set; } = true;

    public ICollection<UsuarioEmpresa> Usuarios { get; } = [];
}
