using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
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

        var consulta = origem.Filtrar(mapa, parametros);

        var total = await consulta.CountAsync(ct);
        var itens = await mapa.AplicarOrdem(consulta, parametros.OrdensSolicitadas())
            .Skip(parametros.Deslocamento())
            .Take(parametros.Tamanho)
            .Select(projecao)
            .ToListAsync(ct);

        return new PaginaDeResultado<TDto>(itens, total);
    }

    /// <summary>
    /// Só a busca e os filtros do contrato comum, sem ordenar nem paginar: para quem precisa do conjunto filtrado inteiro (totais, resumos).
    /// </summary>
    public static IQueryable<T> Filtrar<T>(this IQueryable<T> origem, MapaDeListagem<T> mapa, ParametrosDeListagem parametros)
    {
        ArgumentNullException.ThrowIfNull(origem);
        ArgumentNullException.ThrowIfNull(mapa);
        ArgumentNullException.ThrowIfNull(parametros);

        var consulta = origem;

        var busca = (parametros.Busca ?? "").Trim();
        if (busca.Length > 0 && mapa.CamposDeBusca.Count == 0 && mapa.CamposDeDigitos.Count == 0)
        {
            throw new ListagemInvalidaException("busca", "Este cadastro não tem busca por texto.");
        }

        if (EhBuscaNumerica(busca) && mapa.CamposDeDigitos.Count > 0)
        {
            // "(41) 99999" ou "529.982": a pessoa digitou um número com máscara. Procura os dígitos como um todo
            // nos campos numéricos (ou o texto exato, para nomes que tenham número).
            consulta = consulta.Where(TesteNumerico(mapa, busca));
        }
        else
        {
            foreach (var termo in busca.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                // Cada palavra precisa aparecer em algum dos campos: "ana curitiba" acha Ana em Curitiba.
                consulta = consulta.Where(TesteDaPalavra(mapa, termo));
            }
        }

        foreach (var filtro in parametros.FiltrosSolicitados())
        {
            consulta = mapa.AplicarFiltro(consulta, filtro);
        }

        return consulta;
    }

    /// <summary>Só dígitos e símbolos de máscara, com pelo menos 3 dígitos.</summary>
    private static bool EhBuscaNumerica(string busca) =>
        busca.Length > 0 && busca.All(c => char.IsAsciiDigit(c) || " ()-./+".Contains(c, StringComparison.Ordinal)) && busca.Count(char.IsAsciiDigit) >= 3;

    private static Expression<Func<T, bool>> TesteNumerico<T>(MapaDeListagem<T> mapa, string busca)
    {
        var parametro = Expression.Parameter(typeof(T), "e");
        var digitos = new string([.. busca.Where(char.IsAsciiDigit)]);
        var testes = mapa.CamposDeDigitos.Select(c => ConsultaDeTexto.ContemDigitos(c, digitos))
            .Concat(mapa.CamposDeBusca.Select(c => ConsultaDeTexto.Contem(c, busca)));

        Expression? ou = null;
        foreach (var teste in testes)
        {
            var corpo = new TrocaDeParametro(teste.Parameters[0], parametro).Visit(teste.Body);
            ou = ou is null ? corpo : Expression.OrElse(ou, corpo);
        }

        return Expression.Lambda<Func<T, bool>>(ou!, parametro);
    }

    private static Expression<Func<T, bool>> TesteDaPalavra<T>(MapaDeListagem<T> mapa, string termo)
    {
        var parametro = Expression.Parameter(typeof(T), "e");
        var testes = mapa.CamposDeBusca.Select(c => ConsultaDeTexto.Contem(c, termo)).ToList();

        var digitos = new string([.. termo.Where(char.IsAsciiDigit)]);
        if (digitos.Length >= 3)
        {
            testes.AddRange(mapa.CamposDeDigitos.Select(c => ConsultaDeTexto.ContemDigitos(c, digitos)));
        }

        Expression? ou = null;
        foreach (var teste in testes)
        {
            var corpo = new TrocaDeParametro(teste.Parameters[0], parametro).Visit(teste.Body);
            ou = ou is null ? corpo : Expression.OrElse(ou, corpo);
        }

        // Palavra sem dígitos suficientes e sem campos de texto: não casa com nada.
        return Expression.Lambda<Func<T, bool>>(ou ?? Expression.Constant(false), parametro);
    }

    private sealed class TrocaDeParametro(ParameterExpression de, ParameterExpression para) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression node) => node == de ? para : base.VisitParameter(node);
    }
}
