using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>A foto principal (a primeira na ordem) de cada produto, para os itens dos documentos consultados.</summary>
internal static class FotosPrincipais
{
    /// <summary>O endereço da foto por produto; o produto sem foto fica de fora.</summary>
    public static async Task<Dictionary<Guid, string>> DosProdutosAsync(ClezarDbContext db, IArmazenamentoDeImagens armazenamento, IEnumerable<Guid> produtoIds, CancellationToken ct)
    {
        var ids = produtoIds.Distinct().ToList();
        var imagens = await db.ProdutoImagens.AsNoTracking()
            .Where(i => ids.Contains(i.ProdutoId))
            .Select(i => new { i.ProdutoId, i.Chave, i.Ordem })
            .ToListAsync(ct);
        return imagens.GroupBy(i => i.ProdutoId).ToDictionary(g => g.Key, g => armazenamento.UrlDe(g.MinBy(i => i.Ordem)!.Chave));
    }
}
