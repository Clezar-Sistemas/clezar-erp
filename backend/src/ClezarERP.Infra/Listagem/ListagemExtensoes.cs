using System.Linq.Expressions;
using ClezarERP.Application.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Listagem;

public static class ListagemExtensoes
{
    /// <summary>
    /// Aplica busca, filtros, ordenação e paginação do contrato comum sobre a consulta e devolve a página com o total.
    /// A projeção para o DTO acontece antes da paginação, no banco.
    /// </summary>
    public static async Task<PaginaDeResultado<TDto>> ListarAsync<T, TDto>(
        this IQueryable<T> origem,
        MapaDeListagem<T> mapa,
        ParametrosDeListagem parametros,
        Expression<Func<T, TDto>> projecao,
        CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(origem);
        ArgumentNullException.ThrowIfNull(mapa);
        ArgumentNullException.ThrowIfNull(parametros);
        ArgumentNullException.ThrowIfNull(projecao);

        if (parametros.Tamanho is < 1 or > ParametrosDeListagem.TamanhoMaximo)
        {
            throw new ListagemInvalidaException("tamanho", $"O tamanho da página deve ficar entre 1 e {ParametrosDeListagem.TamanhoMaximo}.");
        }

        var consulta = origem;

        foreach (var termo in (parametros.Busca ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (mapa.CamposDeBusca.Count == 0)
            {
                throw new ListagemInvalidaException("busca", "Este cadastro não tem busca por texto.");
            }

            // Cada palavra precisa aparecer em algum dos campos: "ana curitiba" acha Ana em Curitiba.
            consulta = consulta.Where(OuEntreCampos(mapa.CamposDeBusca, termo));
        }

        foreach (var filtro in parametros.FiltrosSolicitados())
        {
            consulta = mapa.AplicarFiltro(consulta, filtro);
        }

        var total = await consulta.CountAsync(ct);
        var itens = await mapa.AplicarOrdem(consulta, parametros.OrdemSolicitada())
            .Skip(parametros.Deslocamento())
            .Take(parametros.Tamanho)
            .Select(projecao)
            .ToListAsync(ct);

        return new PaginaDeResultado<TDto>(itens, total);
    }

    private static Expression<Func<T, bool>> OuEntreCampos<T>(IReadOnlyList<Expression<Func<T, string?>>> campos, string termo)
    {
        var parametro = Expression.Parameter(typeof(T), "e");
        Expression? ou = null;
        foreach (var campo in campos)
        {
            var teste = ConsultaDeTexto.Contem(campo, termo);
            var corpo = new TrocaDeParametro(teste.Parameters[0], parametro).Visit(teste.Body);
            ou = ou is null ? corpo : Expression.OrElse(ou, corpo);
        }

        return Expression.Lambda<Func<T, bool>>(ou!, parametro);
    }

    private sealed class TrocaDeParametro(ParameterExpression de, ParameterExpression para) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression node) => node == de ? para : base.VisitParameter(node);
    }
}
