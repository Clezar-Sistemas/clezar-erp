using System.Text.Json;
using System.Text.RegularExpressions;
using ClezarERP.Application.Identidade.Preferencias;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

public sealed partial class PreferenciasDoUsuarioService(ClezarDbContext db) : IPreferenciasDoUsuarioService
{
    private const int MaximoDeAcoes = 100;

    // Ação: letras minúsculas, números e ponto ("lista.novo"). Combinação: modificadores e uma tecla ("mod+shift+s", "arrowdown", "mais").
    [GeneratedRegex("^[a-z0-9.]{1,60}$")]
    private static partial Regex NomeDeAcao();

    [GeneratedRegex("^(mod\\+|shift\\+|alt\\+|ctrl\\+){0,4}[a-z0-9]{1,20}$")]
    private static partial Regex Combinacao();

    public async Task<AtalhosDoUsuarioDto> ObterAtalhosAsync(Guid usuarioId, CancellationToken ct)
    {
        var json = await db.PreferenciasDoUsuario.AsNoTracking().Where(p => p.UsuarioId == usuarioId).Select(p => p.Atalhos).SingleOrDefaultAsync(ct);
        return Ler(json);
    }

    public async Task<AtalhosDoUsuarioDto?> SalvarAtalhosAsync(Guid usuarioId, AtalhosDoUsuarioDto atalhos, CancellationToken ct)
    {
        if (!Valido(atalhos.Mac) || !Valido(atalhos.Windows))
        {
            return null;
        }

        var json = JsonSerializer.Serialize(new { mac = atalhos.Mac, windows = atalhos.Windows });
        var preferencias = await db.PreferenciasDoUsuario.SingleOrDefaultAsync(p => p.UsuarioId == usuarioId, ct);
        if (preferencias is null)
        {
            db.PreferenciasDoUsuario.Add(new PreferenciasDoUsuario { UsuarioId = usuarioId, Atalhos = json });
        }
        else
        {
            preferencias.Atalhos = json;
        }

        await db.SaveChangesAsync(ct);
        return atalhos;
    }

    private static bool Valido(Dictionary<string, string> atalhos) =>
        atalhos.Count <= MaximoDeAcoes && atalhos.All(a => NomeDeAcao().IsMatch(a.Key) && Combinacao().IsMatch(a.Value));

    private static AtalhosDoUsuarioDto Ler(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new AtalhosDoUsuarioDto([], []);
        }

        using var documento = JsonDocument.Parse(json);
        return new AtalhosDoUsuarioDto(Secao(documento.RootElement, "mac"), Secao(documento.RootElement, "windows"));
    }

    private static Dictionary<string, string> Secao(JsonElement raiz, string nome) =>
        raiz.TryGetProperty(nome, out var secao) && secao.ValueKind == JsonValueKind.Object
            ? secao.EnumerateObject().Where(p => p.Value.ValueKind == JsonValueKind.String).ToDictionary(p => p.Name, p => p.Value.GetString()!)
            : [];
}
