using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>Um destaque que se cola no produto e sai no catálogo (ex.: "Brilha no escuro"), com imagem opcional (ADR 0020).</summary>
public sealed class Selo : CadastroComNome
{
    /// <summary>Caminho da imagem no armazenamento, com o prefixo da empresa; nula, o selo é só o nome.</summary>
    public string? ImagemChave { get; set; }
}
