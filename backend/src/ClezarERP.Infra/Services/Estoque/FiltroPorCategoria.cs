using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Comum;
using ClezarERP.Infra.Listagem;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Filtro "categoriaId" das listas de produto: escolher uma categoria traz também os produtos das categorias de baixo.
/// O mapa de listagem só sabe comparar igualdade, então o filtro sai dos parâmetros e vira condição na consulta.
/// </summary>
internal static class FiltroPorCategoria
{
    public const string Coluna = "categoriaId";

    public static (IQueryable<Produto> Consulta, ParametrosDeListagem Parametros) Aplicar(IQueryable<Produto> consulta, ParametrosDeListagem parametros, ArvoreDeCategorias<Categoria> arvore)
    {
        var filtros = parametros.FiltrosSolicitados().ToList();
        var porCategoria = filtros.FirstOrDefault(f => f.Coluna.Equals(Coluna, StringComparison.OrdinalIgnoreCase));
        if (porCategoria is null)
        {
            return (consulta, parametros);
        }

        if (!Guid.TryParse(porCategoria.Valor, out var raiz))
        {
            throw new ListagemInvalidaException($"filtro.{Coluna}", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo.");
        }

        var categorias = arvore.EmOrdemDeArvore().Where(c => arvore.EhDaSubarvore(raiz, c.Id)).Select(c => c.Id).ToList();
        return (
            consulta.Where(p => p.CategoriaId != null && categorias.Contains(p.CategoriaId.Value)),
            parametros with { Filtro = [.. filtros.Where(f => f != porCategoria).Select(f => $"{f.Coluna}:{f.Valor}")] });
    }
}
