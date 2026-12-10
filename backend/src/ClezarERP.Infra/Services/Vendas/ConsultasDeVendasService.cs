using ClezarERP.Application.Vendas.Consultas;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Financeiro;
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
        var (inicio, fim, erro) = Periodo(de, ate);
        if (erro is not null)
        {
            return ResultadoDeVenda.Invalido<VendasPorProdutoDto>("ate", erro);
        }

        var itens = await db.ItensDeVenda.AsNoTracking()
            // A peça sob medida não é um produto do cadastro: fica fora do relatório por produto.
            .Where(i => i.SkuId != null && i.Venda.Status == StatusDaVenda.Gerada && i.Venda.Data >= inicio && i.Venda.Data <= fim)
            .Select(i => new { i.Sku!.ProdutoId, i.Sku.Produto.Referencia, i.Sku.Produto.Nome, i.Quantidade, i.Total, i.CustoUnitario, TotalDaVenda = i.Venda.Total, DescontoDaVenda = i.Venda.Desconto })
            .ToListAsync(ct);

        // O que voltou sai das peças vendidas daquele produto, pelo valor que teve na venda.
        var voltaram = (await db.DevolucoesDeVenda.AsNoTracking()
                .Where(d => d.Venda.Status == StatusDaVenda.Gerada && d.Venda.Data >= inicio && d.Venda.Data <= fim)
                .SelectMany(d => d.Itens)
                .Where(i => i.ItemDeVenda.SkuId != null)
                .Select(i => new { i.ItemDeVenda.Sku!.ProdutoId, i.Quantidade, i.Valor, i.ItemDeVenda.CustoUnitario })
                .ToListAsync(ct))
            .ToLookup(i => i.ProdutoId);

        var linhas = itens
            .GroupBy(i => new { i.ProdutoId, i.Referencia, i.Nome })
            .Select(g =>
            {
                var devolvidas = voltaram[g.Key.ProdutoId].ToList();
                var pecas = g.Sum(i => i.Quantidade) - devolvidas.Sum(d => d.Quantidade);
                // O desconto sobre a venda toda se reparte pelos itens.
                var total = Math.Round(g.Sum(i => i.Total * i.TotalDaVenda / (i.TotalDaVenda + i.DescontoDaVenda)), 2, MidpointRounding.AwayFromZero) - devolvidas.Sum(d => d.Valor);
                decimal? custo = g.Any(i => i.CustoUnitario is null)
                    ? null
                    : g.Sum(i => i.Quantidade * i.CustoUnitario!.Value) - devolvidas.Sum(d => d.Quantidade * (d.CustoUnitario ?? 0m));
                return new LinhaDeProdutoVendidoDto(g.Key.ProdutoId, g.Key.Referencia, g.Key.Nome, pecas, total, custo, total - custo);
            })
            .Where(l => l.Pecas > 0)
            .OrderByDescending(l => l.Total)
            .ThenBy(l => l.Referencia, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        return ResultadoDeVenda.Ok(new VendasPorProdutoDto(inicio, fim, linhas.Sum(l => l.Pecas), linhas.Sum(l => l.Total), linhas.Sum(l => l.Margem ?? 0m), linhas.Count(l => l.Margem is null), linhas));
    }

    public async Task<ResultadoDeVenda<ResumoDeVendasDto>> ResumoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var (inicio, fim, erro) = Periodo(de, ate);
        if (erro is not null)
        {
            return ResultadoDeVenda.Invalido<ResumoDeVendasDto>("ate", erro);
        }

        var geradas = db.Vendas.AsNoTracking().Where(v => v.Status == StatusDaVenda.Gerada && v.Data >= inicio && v.Data <= fim);
        var vendas = await geradas
            .Select(v => new
            {
                v.Data,
                PessoaId = v.ClienteId ?? v.RevendedorId,
                Pessoa = v.Cliente != null ? v.Cliente.Nome : v.Revendedor != null ? v.Revendedor.Nome : "Consumidor final",
                Total = v.Total - (db.DevolucoesDeVenda.Where(d => d.VendaId == v.Id).Sum(d => (decimal?)d.ValorDasPecas) ?? 0m),
            })
            .ToListAsync(ct);
        var porMeio = await db.ContasAReceber.AsNoTracking()
            .Where(t => t.OrigemTipo == Venda.OrigemDosTitulos && t.Status != StatusDoTitulo.Cancelado && t.Status != StatusDoTitulo.Substituido && geradas.Any(v => v.Id == t.OrigemId))
            .GroupBy(t => t.MeioDePagamento != null ? t.MeioDePagamento.Nome : "A receber, sem meio")
            .Select(g => new { Meio = g.Key, Total = g.Sum(t => t.Valor) })
            .ToListAsync(ct);

        var total = vendas.Sum(v => v.Total);
        return ResultadoDeVenda.Ok(new ResumoDeVendasDto(
            inicio,
            fim,
            vendas.Count,
            total,
            vendas.Count == 0 ? 0m : Math.Round(total / vendas.Count, 2, MidpointRounding.AwayFromZero),
            [.. vendas.GroupBy(v => v.Data).OrderBy(g => g.Key).Select(g => new VendasDoDiaDto(g.Key, g.Count(), g.Sum(v => v.Total)))],
            [.. vendas.GroupBy(v => new { v.PessoaId, v.Pessoa }).Select(g => new VendasDoClienteDto(g.Key.PessoaId, g.Key.Pessoa, g.Count(), g.Sum(v => v.Total))).OrderByDescending(l => l.Total)],
            [.. porMeio.OrderByDescending(m => m.Total).Select(m => new RecebimentoPorMeioDto(m.Meio, m.Total))]));
    }

    private (DateOnly Inicio, DateOnly Fim, string? Erro) Periodo(DateOnly? de, DateOnly? ate)
    {
        var hoje = RelogioDoBrasil.Hoje(relogio);
        var inicio = de ?? new DateOnly(hoje.Year, hoje.Month, 1);
        var fim = ate ?? hoje;
        return (inicio, fim, fim < inicio ? "A data final não pode ser antes da inicial." : fim.DayNumber - inicio.DayNumber > MaximoDeDias ? $"O período vai até {MaximoDeDias} dias." : null);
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
