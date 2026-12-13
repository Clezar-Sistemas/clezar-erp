using System.Reflection;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Produtos;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

internal enum TipoDeColuna
{
    Texto,
    Inteiro,
    Decimal,
    SimNao,
}

/// <summary>Uma coluna da planilha, ligada à propriedade do pedido (ou do item por tamanho) que ela preenche.</summary>
internal sealed record Coluna(ImportavelAttribute Anotacao, PropertyInfo Propriedade, TipoDeColuna Tipo, bool Varios)
{
    public string Nome => Anotacao.Coluna;
}

internal sealed record GrupoPorTamanho(PropertyInfo Lista, Type Item, IReadOnlyList<Coluna> Colunas);

/// <summary>As colunas que a planilha aceita, lidas das anotações do <see cref="ProdutoRequest"/>: campo novo anotado já entra.</summary>
internal static class ColunasImportaveis
{
    public static IReadOnlyList<Coluna> Fixas { get; } = Ler(typeof(ProdutoRequest));

    public static IReadOnlyList<GrupoPorTamanho> Grupos { get; } =
    [
        .. typeof(ProdutoRequest).GetProperties()
            .Where(p => p.IsDefined(typeof(ImportavelPorTamanhoAttribute)))
            .Select(p => new GrupoPorTamanho(p, p.PropertyType.GetGenericArguments()[0], Ler(p.PropertyType.GetGenericArguments()[0]))),
    ];

    public static IEnumerable<Coluna> PorTamanho => Grupos.SelectMany(g => g.Colunas);

    /// <summary>A coluna por tamanho e o tamanho de um cabeçalho como "estoque_gg".</summary>
    public static (Coluna Coluna, string Tamanho)? DoTamanho(string cabecalho)
    {
        foreach (var coluna in PorTamanho)
        {
            var prefixo = coluna.Nome + "_";
            if (cabecalho.Length > prefixo.Length && cabecalho.StartsWith(prefixo, StringComparison.Ordinal))
            {
                return (coluna, cabecalho[prefixo.Length..]);
            }
        }

        return null;
    }

    private static List<Coluna> Ler(Type tipo) =>
    [
        .. tipo.GetProperties()
            .Select(p => (Propriedade: p, Anotacao: p.GetCustomAttribute<ImportavelAttribute>()))
            .Where(x => x.Anotacao is not null)
            .Select(x => new Coluna(x.Anotacao!, x.Propriedade, TipoDe(x.Propriedade.PropertyType), x.Propriedade.PropertyType == typeof(IReadOnlyList<Guid>))),
    ];

    private static TipoDeColuna TipoDe(Type tipo)
    {
        var base_ = Nullable.GetUnderlyingType(tipo) ?? tipo;
        if (base_ == typeof(bool))
        {
            return TipoDeColuna.SimNao;
        }

        if (base_ == typeof(decimal))
        {
            return TipoDeColuna.Decimal;
        }

        return base_ == typeof(int) ? TipoDeColuna.Inteiro : TipoDeColuna.Texto;
    }
}
