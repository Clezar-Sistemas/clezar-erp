using System.Text.Json;

namespace ClezarERP.Infra.Services.Catalogo;

/// <summary>As imagens que um documento de modelo usa.</summary>
internal static class ImagensDoDocumento
{
    private const string CampoDaImagem = "imagemChave";

    /// <summary>
    /// Só as chaves desta empresa: o documento vem do cliente e não decide o que mostrar (nem entregar) de outra.
    /// </summary>
    public static IEnumerable<string> Chaves(JsonElement documento, Guid? empresaId) =>
        Todas(documento).Where(c => c.StartsWith($"{empresaId}/", StringComparison.Ordinal)).Distinct();

    private static IEnumerable<string> Todas(JsonElement elemento) => elemento.ValueKind switch
    {
        JsonValueKind.Object => elemento.EnumerateObject().SelectMany(p =>
            p.Name == CampoDaImagem && p.Value.ValueKind == JsonValueKind.String ? [p.Value.GetString()!] : Todas(p.Value)),
        JsonValueKind.Array => elemento.EnumerateArray().SelectMany(Todas),
        _ => [],
    };
}
