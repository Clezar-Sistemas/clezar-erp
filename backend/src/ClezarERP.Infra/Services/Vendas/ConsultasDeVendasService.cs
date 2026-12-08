using ClezarERP.Application.Vendas.Consultas;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>Consultas de leitura sobre as vendas. Venda cancelada não conta em nenhuma.</summary>
public sealed class ConsultasDeVendasService(ClezarDbContext db, TimeProvider relogio) : IConsultasDeVendasService
{
    private const int MaximoDeDias = 366;

    public async Task<ResultadoDeVenda<VendasPorProdutoDto>> PorProdutoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var hoje = RelogioDoBrasil.Hoje(relogio);
        var inicio = de ?? new DateOnly(hoje.Year, hoje.Month, 1);
        var fim = ate ?? hoje;
        if (fim < inicio)
        {
            return ResultadoDeVenda.Invalido<VendasPorProdutoDto>("ate", "A data final não pode ser antes da inicial.");
        }

        if (fim.DayNumber - inicio.DayNumber > MaximoDeDias)
        {
            return ResultadoDeVenda.Invalido<VendasPorProdutoDto>("ate", $"O período vai até {MaximoDeDias} dias.");
        }

        var agrupados = await db.ItensDeVenda.AsNoTracking()
            .Where(i => i.Venda.Status == StatusDaVenda.Gerada && i.Venda.Data >= inicio && i.Venda.Data <= fim)
            .GroupBy(i => new { i.Sku.ProdutoId, i.Sku.Produto.Referencia, i.Sku.Produto.Nome })
            .Select(g => new { g.Key.ProdutoId, g.Key.Referencia, g.Key.Nome, Pecas = g.Sum(i => i.Quantidade), Total = g.Sum(i => i.Total) })
            .ToListAsync(ct);
        // O que voltou sai das peças vendidas daquele produto.
        var voltaram = await db.DevolucoesDeVenda.AsNoTracking()
            .Where(d => d.Venda.Status == StatusDaVenda.Gerada && d.Venda.Data >= inicio && d.Venda.Data <= fim)
            .SelectMany(d => d.Itens)
            .GroupBy(i => i.ItemDeVenda.Sku.ProdutoId)
            .Select(g => new { ProdutoId = g.Key, Pecas = g.Sum(i => i.Quantidade), Total = g.Sum(i => i.Valor) })
            .ToDictionaryAsync(v => v.ProdutoId, ct);
        var linhas = agrupados
            .Select(l => voltaram.TryGetValue(l.ProdutoId, out var v) ? l with { Pecas = l.Pecas - v.Pecas, Total = l.Total - v.Total } : l)
            .Where(l => l.Pecas > 0)
            .OrderByDescending(l => l.Total)
            .ThenBy(l => l.Referencia, StringComparer.CurrentCultureIgnoreCase)
            .Select(l => new LinhaDeProdutoVendidoDto(l.ProdutoId, l.Referencia, l.Nome, l.Pecas, l.Total))
            .ToList();

        return ResultadoDeVenda.Ok(new VendasPorProdutoDto(inicio, fim, linhas.Sum(l => l.Pecas), linhas.Sum(l => l.Total), linhas));
    }

    public async Task<ResumoDoClienteDto> ResumoDoClienteAsync(Guid pessoaId, CancellationToken ct)
    {
        var vendas = db.Vendas.AsNoTracking().Where(v => (v.ClienteId == pessoaId || v.RevendedorId == pessoaId) && v.Status == StatusDaVenda.Gerada);
        var quantidade = await vendas.CountAsync(ct);
        if (quantidade == 0)
        {
            return new ResumoDoClienteDto(0, 0m, null);
        }

        var devolvido = await db.DevolucoesDeVenda.Where(d => vendas.Any(v => v.Id == d.VendaId)).SumAsync(d => (decimal?)d.ValorDasPecas, ct) ?? 0m;
        return new ResumoDoClienteDto(quantidade, await vendas.SumAsync(v => v.Total, ct) - devolvido, await vendas.MaxAsync(v => (DateOnly?)v.Data, ct));
    }
}
