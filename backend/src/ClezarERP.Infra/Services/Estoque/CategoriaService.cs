using ClezarERP.Application.Estoque.Categorias;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>Categorias de produto, em árvore. As regras são as de toda categoria em árvore (ver <see cref="CategoriaEmArvoreService{TEntidade, TDto, TResumo, TRequest}"/>).</summary>
public sealed class CategoriaService(ClezarDbContext db)
    : CategoriaEmArvoreService<Categoria, CategoriaDto, CategoriaResumoDto, CategoriaRequest>(db), ICategoriaService
{
    protected override CategoriaResumoDto CriarResumo(Categoria c, string caminho, int nivel, bool encontrada) =>
        new(c.Id, c.Nome, caminho, nivel, c.ParentId, c.Ativo, encontrada);

    protected override CategoriaDto Mapear(Categoria c, string caminho) => new(c.Id, c.Nome, c.ParentId, caminho, c.Ativo, c.Version);
}
