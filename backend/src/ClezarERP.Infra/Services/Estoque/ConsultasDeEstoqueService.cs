using ClezarERP.Application.Estoque.Consultas;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>Leituras sobre o estoque parado e o dinheiro que ele representa.</summary>
public sealed class ConsultasDeEstoqueService(ClezarDbContext db, TimeProvider relogio) : IConsultasDeEstoqueService
{
    public async Task<PosicaoDoEstoqueDto> PosicaoAsync(CancellationToken ct)
    {
        var hoje = RelogioDoBrasil.Hoje(relogio);
        var saldos = await db.Saldos.AsNoTracking()
            .Where(s => s.Quantidade > 0)
            .Join(db.Skus, s => s.SkuId, k => k.Id, (s, k) => new { s.Quantidade, k.Produto.Id, k.Produto.Referencia, k.Produto.Nome, k.Produto.Custo, PrecoVarejo = k.Produto.PrecoPorTamanho && k.PrecoVarejo != null ? k.PrecoVarejo.Value : k.Produto.PrecoVarejo, k.Produto.CriadoEm })
            .ToListAsync(ct);
        var ultimas = await db.ItensDeVenda.AsNoTracking()
            .Where(i => i.SkuId != null && i.Venda.Status == StatusDaVenda.Gerada)
            .GroupBy(i => i.Sku!.ProdutoId)
            .Select(g => new { ProdutoId = g.Key, Data = g.Max(i => i.Venda.Data) })
            .ToDictionaryAsync(u => u.ProdutoId, u => u.Data, ct);

        var linhas = saldos
            .GroupBy(s => new { s.Id, s.Referencia, s.Nome, s.Custo, s.CriadoEm })
            .Select(g =>
            {
                var pecas = g.Sum(s => s.Quantidade);
                DateOnly? ultima = ultimas.TryGetValue(g.Key.Id, out var data) ? data : null;
                var desde = ultima ?? DateOnly.FromDateTime(g.Key.CriadoEm);
                return new LinhaDaPosicaoDto(g.Key.Id, g.Key.Referencia, g.Key.Nome, pecas, g.Key.Custo is > 0 ? pecas * g.Key.Custo : null, g.Sum(s => s.Quantidade * s.PrecoVarejo), ultima, Math.Max(hoje.DayNumber - desde.DayNumber, 0));
            })
            .OrderByDescending(l => l.DiasSemVender)
            .ThenBy(l => l.Referencia, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        return new PosicaoDoEstoqueDto(linhas.Sum(l => l.Pecas), linhas.Sum(l => l.ValorAoCusto ?? 0m), linhas.Sum(l => l.ValorNoVarejo), linhas.Count(l => l.ValorAoCusto is null), linhas);
    }
}
