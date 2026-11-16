using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

public enum NaturezaFinanceira
{
    Receita,
    Despesa,
}

/// <summary>
/// Para que serve o dinheiro que entra ou sai (matéria-prima, aluguel, frete...), em árvore (ver <see cref="CategoriaEmArvore"/>):
/// "Despesas › Pessoal › Salários". A <see cref="Natureza"/> é da raiz: toda subcategoria tem a da categoria de cima, e mudar a
/// da raiz muda a de tudo que está abaixo dela.
/// </summary>
public sealed class CategoriaFinanceira : CategoriaEmArvore
{
    public NaturezaFinanceira Natureza { get; set; }
}
