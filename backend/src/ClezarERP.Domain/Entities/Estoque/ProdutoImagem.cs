using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Uma foto do produto (ADR 0008). O banco guarda só a <see cref="Chave"/> do arquivo no armazenamento (nunca o endereço
/// completo, que muda de um ambiente para outro). <see cref="Ordem"/> começa em 0: a de ordem 0 é a principal. Cada produto tem
/// uma principal e até 4 extras.
/// </summary>
public sealed class ProdutoImagem : EntidadeTenant
{
    public const int MaximoPorProduto = 10;

    public Guid ProdutoId { get; set; }

    /// <summary>Caminho do arquivo no armazenamento, com o prefixo da empresa ("empresaId/arquivo.jpg").</summary>
    public string Chave { get; set; } = "";

    public string TipoDoArquivo { get; set; } = "";

    public int Ordem { get; set; }
}
