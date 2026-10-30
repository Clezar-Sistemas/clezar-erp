using ClezarERP.Domain.Comum;

namespace ClezarERP.Domain.Identidade;

public class Empresa : EntidadeBase
{
    public string Nome { get; set; } = "";

    public bool Ativa { get; set; } = true;

    public ICollection<UsuarioEmpresa> Usuarios { get; } = [];
}
