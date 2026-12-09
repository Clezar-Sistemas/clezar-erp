using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Produto é a REF (referência): um pijama conjunto já numa estampa/cor específica (ADR 0007). A referência é digitada, nunca
/// gerada, e única por empresa sem diferenciar maiúsculas de minúsculas. A grade escolhida na criação define os
/// <see cref="Skus"/> (um por tamanho) e não muda depois. Com movimentação não é excluído: é desativado.
/// </summary>
public sealed class Produto : EntidadeTenant
{
    public string Referencia { get; set; } = "";

    public string Nome { get; set; } = "";

    public Guid MarcaId { get; set; }

    public Marca Marca { get; set; } = null!;

    public Guid? CategoriaId { get; set; }

    public Categoria? Categoria { get; set; }

    public Guid? ColecaoId { get; set; }

    public Colecao? Colecao { get; set; }

    public Guid? ComposicaoId { get; set; }

    public Composicao? Composicao { get; set; }

    /// <summary>Verdadeiro para pijama fechado, falso para aberto. Só descreve o produto: não muda estoque nem venda.</summary>
    public bool Fechado { get; set; }

    public Guid GradeId { get; set; }

    public Grade Grade { get; set; } = null!;

    public decimal PrecoVarejo { get; set; }

    public decimal PrecoAtacado { get; set; }

    /// <summary>
    /// Com isto ligado, cada tamanho (SKU) pode ter o seu preço; o que ficar em branco usa o preço do produto. Desligado, todos os
    /// tamanhos custam o mesmo e o preço dos SKUs é ignorado.
    /// </summary>
    public bool PrecoPorTamanho { get; set; }

    /// <summary>Digitado à mão, só para calcular margem.</summary>
    public decimal? Custo { get; set; }

    public bool Ativo { get; set; } = true;

    public List<Sku> Skus { get; set; } = [];

    public List<ProdutoSelo> Selos { get; set; } = [];

    /// <summary>Fotos do produto; a de ordem 0 é a principal.</summary>
    public List<ProdutoImagem> Imagens { get; set; } = [];
}
