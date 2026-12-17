using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.CategoriasFinanceiras;
using ClezarERP.Domain.Comum;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// Categorias financeiras, em árvore. A natureza (receita ou despesa) é da raiz: a subcategoria tem a da categoria de cima, e mudar
/// a da raiz, ou mover uma categoria para dentro de outra, muda a de tudo que está abaixo dela.
/// </summary>
public sealed class CategoriaFinanceiraService(ClezarDbContext db)
    : CategoriaEmArvoreService<CategoriaFinanceira, CategoriaFinanceiraDto, CategoriaFinanceiraResumoDto, CategoriaFinanceiraRequest>(db), ICategoriaFinanceiraService
{
    protected override CategoriaFinanceiraResumoDto CriarResumo(CategoriaFinanceira c, string caminho, int nivel, bool encontrada) =>
        new(c.Id, c.Nome, c.Natureza, caminho, nivel, c.ParentId, c.Ativo, encontrada);

    protected override CategoriaFinanceiraDto Mapear(CategoriaFinanceira c, string caminho) => new(c.Id, c.Nome, c.Natureza, c.ParentId, caminho, c.Ativo, c.Version);

    protected override void Aplicar(CategoriaFinanceira categoria, CategoriaFinanceiraRequest dados, ArvoreDeCategorias<CategoriaFinanceira> arvore)
    {
        // Subcategoria herda a natureza da categoria de cima; só a principal escolhe.
        categoria.Natureza = dados.ParentId is { } pai && arvore.Obter(pai) is { } cima ? cima.Natureza : dados.Natureza;

        // Tudo que está abaixo acompanha (a árvore foi carregada rastreada, então o EF grava a mudança).
        foreach (var abaixo in arvore.Descendentes(categoria.Id))
        {
            abaixo.Natureza = categoria.Natureza;
        }
    }

    protected override Func<CategoriaFinanceira, bool>? FiltroProprio(string coluna, string valor)
    {
        if (!coluna.Equals("natureza", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (!Enum.TryParse<NaturezaFinanceira>(valor, ignoreCase: true, out var natureza) || !Enum.IsDefined(natureza) || int.TryParse(valor, out _))
        {
            throw new ListagemInvalidaException("filtro", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo.");
        }

        return c => c.Natureza == natureza;
    }
}
