using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>Acha pelo nome (sem diferenciar maiúscula) o que a planilha cita. Nome repetido no cadastro é erro: não dá para escolher.</summary>
public sealed class IndicePorNome
{
    private readonly ILookup<string, Guid> _ids;

    private IndicePorNome(IEnumerable<(Guid Id, string Nome)> registros) => _ids = registros.ToLookup(r => r.Nome.Trim(), r => r.Id, StringComparer.OrdinalIgnoreCase);

    public static async Task<IndicePorNome> CarregarAsync(IQueryable<ItemNomeado> consulta, CancellationToken ct) =>
        new((await consulta.ToListAsync(ct)).Select(r => (r.Id, r.Nome)));

    public bool Contem(string nome) => _ids.Contains(nome.Trim());

    public Guid? Achar(LinhaDeCarga linha, string coluna, string nome, string oQue)
    {
        var ids = _ids[nome.Trim()].ToList();
        if (ids.Count == 1)
        {
            return ids[0];
        }

        linha.Erro(coluna, ids.Count == 0 ? $"Não há {oQue} com o nome {nome}." : $"Há mais de um {oQue} com o nome {nome}.");
        return null;
    }
}

public sealed record ItemNomeado(Guid Id, string Nome);

/// <summary>O tamanho (SKU) pela referência do produto e o nome do tamanho.</summary>
public sealed class IndiceDeSkus
{
    private readonly Dictionary<(string, string), Guid> _skus;

    private IndiceDeSkus(Dictionary<(string, string), Guid> skus) => _skus = skus;

    public static async Task<IndiceDeSkus> CarregarAsync(ClezarDbContext db, IEnumerable<string> referencias, CancellationToken ct)
    {
        var pedidas = referencias.Distinct().ToList();
        var skus = await db.Skus.AsNoTracking()
            .Where(s => pedidas.Contains(s.Produto.Referencia))
            .Select(s => new { s.Id, s.Produto.Referencia, Tamanho = s.Tamanho.Nome })
            .ToListAsync(ct);
        return new IndiceDeSkus(skus.ToDictionary(s => Chave(s.Referencia, s.Tamanho), s => s.Id));
    }

    private static (string, string) Chave(string referencia, string tamanho) => (referencia.Trim().ToUpperInvariant(), tamanho.Trim().ToUpperInvariant());

    public Guid? Achar(LinhaDeCarga linha)
    {
        var referencia = linha.Obrigatorio("referencia");
        var tamanho = linha.Obrigatorio("tamanho");
        if (referencia is null || tamanho is null)
        {
            return null;
        }

        if (_skus.TryGetValue(Chave(referencia, tamanho), out var id))
        {
            return id;
        }

        linha.Erro("referencia", $"Não há o produto {referencia} no tamanho {tamanho}.");
        return null;
    }
}
