namespace ClezarERP.Domain.Textos;

/// <summary>
/// Texto em minúsculas e sem acento, para ordenar e buscar ("Coleção" e "colecao" ficam iguais). A aplicação roda com a
/// globalização invariante (Directory.Build.props), sem culturas nem tabelas de normalização, então os acentos do português
/// são trocados à mão.
/// </summary>
public static class TextoParaComparar
{
    private const string Acentuadas = "áàâãäéèêëíìîïóòôõöúùûüçñ";
    private const string Base = "aaaaaeeeeiiiiooooouuuucn";

    public static string Normalizar(string texto)
    {
        ArgumentNullException.ThrowIfNull(texto);
        return string.Create(texto.Length, texto, static (destino, origem) =>
        {
            for (var i = 0; i < origem.Length; i++)
            {
                var c = char.ToLowerInvariant(origem[i]);
                var posicao = Acentuadas.IndexOf(c, StringComparison.Ordinal);
                destino[i] = posicao >= 0 ? Base[posicao] : c;
            }
        });
    }

    /// <summary>Ordem alfabética ignorando maiúsculas e acentos (comparação ordinal sobre o texto normalizado).</summary>
    public static int Comparar(string? a, string? b) => string.CompareOrdinal(Normalizar(a ?? ""), Normalizar(b ?? ""));
}
