using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Identidade;

public class Usuario : EntidadeBase, IComFoto
{
    /// <summary>Chave da foto no armazenamento (ADR 0008); nula sem foto.</summary>
    public string? FotoChave { get; set; }

    public string Nome { get; set; } = "";

    /// <summary>Login único no sistema, sempre em minúsculas.</summary>
    public string Login { get; set; } = "";

    public string SenhaHash { get; set; } = "";

    public bool Ativo { get; set; } = true;

    public bool AdministradorGlobal { get; set; }

    public bool DeveTrocarSenha { get; set; } = true;

    public int TentativasFalhas { get; set; }

    public DateTime? BloqueadoAte { get; set; }

    public ICollection<UsuarioEmpresa> Empresas { get; } = [];
}
