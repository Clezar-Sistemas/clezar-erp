using ClezarERP.Domain.Textos;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>Acha o nome cadastrado que provavelmente é o que a pessoa quis escrever ("Adlto" → "Adulto", "Inverno 27" → "Inverno 2027").</summary>
internal static class NomeParecido
{
    private const int MaximoDeDiferencas = 2;

    public static string? Achar(string valor, IEnumerable<string> existentes)
    {
        var procurado = TextoParaComparar.Normalizar(valor.Trim());
        var melhor = existentes
            .Select(nome => (Nome: nome, Distancia: Distancia(procurado, TextoParaComparar.Normalizar(nome))))
            .Where(x => x.Distancia <= MaximoDeDiferencas && x.Distancia * 3 <= procurado.Length)
            .OrderBy(x => x.Distancia)
            .FirstOrDefault();
        return melhor.Nome;
    }

    /// <summary>Distância de edição (Levenshtein).</summary>
    private static int Distancia(string a, string b)
    {
        var anterior = Enumerable.Range(0, b.Length + 1).ToArray();
        var atual = new int[b.Length + 1];
        for (var i = 1; i <= a.Length; i++)
        {
            atual[0] = i;
            for (var j = 1; j <= b.Length; j++)
            {
                atual[j] = Math.Min(Math.Min(atual[j - 1] + 1, anterior[j] + 1), anterior[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
            }

            (anterior, atual) = (atual, anterior);
        }

        return anterior[b.Length];
    }
}
