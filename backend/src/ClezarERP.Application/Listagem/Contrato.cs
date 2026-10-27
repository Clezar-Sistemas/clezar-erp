using System.Globalization;

namespace ClezarERP.Application.Listagem;

public enum DirecaoDeOrdem
{
    Asc,
    Desc,
}

public sealed record OrdemSolicitada(string Coluna, DirecaoDeOrdem Direcao);

public sealed record FiltroSolicitado(string Coluna, string Valor);

/// <summary>
/// Contrato único das listagens, usado por todo cadastro:
/// <c>?busca=ana&amp;filtro=tipo:atacado&amp;filtro=ativo:true&amp;ordenar=nome:desc&amp;pagina=2&amp;tamanho=25</c>.
/// Colunas de ordenação e de filtro só valem se o endpoint as declarar (nunca viram SQL direto).
/// </summary>
public sealed record ParametrosDeListagem
{
    public const int TamanhoPadrao = 25;

    public const int TamanhoMaximo = 100;

    public const int MaximoDeFiltros = 10;

    public string? Busca { get; init; }

    public int Pagina { get; init; } = 1;

    public int Tamanho { get; init; } = TamanhoPadrao;

    /// <summary>"coluna" ou "coluna:asc|desc".</summary>
    public string? Ordenar { get; init; }

    /// <summary>Cada item é "coluna:valor".</summary>
    public string[]? Filtro { get; init; }

    public OrdemSolicitada? OrdemSolicitada()
    {
        if (string.IsNullOrWhiteSpace(Ordenar))
        {
            return null;
        }

        var partes = Ordenar.Split(':', 2);
        var direcao = partes.Length > 1 && partes[1].Equals("desc", StringComparison.OrdinalIgnoreCase) ? DirecaoDeOrdem.Desc : DirecaoDeOrdem.Asc;
        return new OrdemSolicitada(partes[0].Trim(), direcao);
    }

    public IReadOnlyList<FiltroSolicitado> FiltrosSolicitados() =>
        (Filtro ?? [])
            .Select(f => f.Split(':', 2))
            .Where(p => p.Length == 2)
            .Select(p => new FiltroSolicitado(p[0].Trim(), p[1].Trim()))
            .ToList();

    public int Deslocamento() => (Math.Max(Pagina, 1) - 1) * Tamanho;

    public override string ToString() => string.Create(CultureInfo.InvariantCulture, $"pagina={Pagina} tamanho={Tamanho}");
}

public sealed record PaginaDeResultado<T>(IReadOnlyList<T> Itens, int Total);

/// <summary>Pedido de listagem que o endpoint não suporta (coluna desconhecida, valor inválido). Vira HTTP 400.</summary>
public sealed class ListagemInvalidaException : Exception
{
    public ListagemInvalidaException(string campo, string mensagem)
        : base(mensagem)
    {
        Campo = campo;
    }

    public ListagemInvalidaException()
    {
    }

    public ListagemInvalidaException(string mensagem)
        : base(mensagem)
    {
        Campo = "listagem";
    }

    public ListagemInvalidaException(string mensagem, Exception innerException)
        : base(mensagem, innerException)
    {
        Campo = "listagem";
    }

    public string Campo { get; } = "listagem";
}
