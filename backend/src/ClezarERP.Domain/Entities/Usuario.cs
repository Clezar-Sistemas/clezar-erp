namespace ClezarERP.Domain.Entities;

public class Usuario : EntidadeBase
{
    public string Nome { get; set; } = "";

    /// <summary>Login único no sistema, sempre em minúsculas.</summary>
    public string Login { get; set; } = "";

    public string SenhaHash { get; set; } = "";

    public bool Ativo { get; set; } = true;

    public bool AdministradorGlobal { get; set; }

    public bool DeveTrocarSenha { get; set; } = true;

    public ICollection<UsuarioEmpresa> Empresas { get; } = [];
}
