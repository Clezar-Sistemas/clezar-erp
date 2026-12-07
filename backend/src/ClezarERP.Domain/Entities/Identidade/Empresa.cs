using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Identidade;

public class Empresa : EntidadeBase
{
    public string Nome { get; set; } = "";

    public bool Ativa { get; set; } = true;

    /// <summary>Chave do arquivo da logo no armazenamento de imagens (ADR 0008); nula, a empresa não tem logo.</summary>
    public string? LogoChave { get; set; }

    /// <summary>Cor da empresa ("#rrggbb"), a luz atrás da tela de Início; nula, vale a cor padrão.</summary>
    public string? Cor { get; set; }

    /// <summary>Só os dígitos, com DDD (e o país, se informado). Usado no catálogo (ADR 0020).</summary>
    public string? Whatsapp { get; set; }

    /// <summary>Usuário do Instagram, sem o "@".</summary>
    public string? Instagram { get; set; }

    public string? Endereco { get; set; }

    public ICollection<UsuarioEmpresa> Usuarios { get; } = [];
}
