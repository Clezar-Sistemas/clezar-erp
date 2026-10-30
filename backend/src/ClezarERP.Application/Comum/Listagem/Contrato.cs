using System.Globalization;

namespace ClezarERP.Application.Comum.Listagem;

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
/// Várias colunas de ordenação vão separadas por vírgula, na ordem de prioridade: <c>ordenar=cidade:asc,nome:desc</c>.
/// Colunas de ordenação e de filtro só valem se o endpoint as declarar (nunca viram SQL direto).
/// </summary>
public sealed record ParametrosDeListagem
{
    public const int TamanhoPadrao = 25;

    public const int TamanhoMaximo = 100;

    public const int MaximoDeFiltros = 10;

    public const int MaximoDeOrdenacoes = 4;

    public string? Busca { get; init; }

    public int Pagina { get; init; } = 1;

    public int Tamanho { get; init; } = TamanhoPadrao;

    /// <summary>"coluna" ou "coluna:asc|desc"; várias colunas separadas por vírgula, da mais para a menos importante.</summary>
    public string? Ordenar { get; init; }

    /// <summary>Cada item é "coluna:valor".</summary>
    public string[]? Filtro { get; init; }

    public IReadOnlyList<OrdemSolicitada> OrdensSolicitadas()
    {
        if (string.IsNullOrWhiteSpace(Ordenar))
        {
            return [];
        }

        var itens = Ordenar.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (itens.Length > MaximoDeOrdenacoes)
        {
            throw new ListagemInvalidaException("ordenar", $"No máximo {MaximoDeOrdenacoes} colunas de ordenação por pedido.");
        }

        var ordens = new List<OrdemSolicitada>(itens.Length);
        foreach (var item in itens)
        {
            var partes = item.Split(':', 2);
            var direcao = partes.Length > 1 && partes[1].Equals("desc", StringComparison.OrdinalIgnoreCase) ? DirecaoDeOrdem.Desc : DirecaoDeOrdem.Asc;
            var coluna = partes[0].Trim();
            if (ordens.Any(o => o.Coluna.Equals(coluna, StringComparison.OrdinalIgnoreCase)))
            {
                throw new ListagemInvalidaException("ordenar", $"A coluna '{coluna}' aparece mais de uma vez na ordenação.");
            }

            ordens.Add(new OrdemSolicitada(coluna, direcao));
        }

        return ordens;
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
