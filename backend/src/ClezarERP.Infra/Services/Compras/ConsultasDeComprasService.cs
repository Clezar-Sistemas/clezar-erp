using ClezarERP.Application.Compras.Consultas;
using ClezarERP.Application.Compras.Registros;
using ClezarERP.Domain.Entities.Compras;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Compras;

/// <summary>Consultas de leitura sobre as compras. Compra cancelada não conta em nenhuma.</summary>
public sealed class ConsultasDeComprasService(ClezarDbContext db, TimeProvider relogio) : IConsultasDeComprasService
{
    private const int MaximoDeDias = 366;

    public async Task<ResultadoDeCompra<ComprasPorFornecedorDto>> PorFornecedorAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var hoje = RelogioDoBrasil.Hoje(relogio);
        var inicio = de ?? new DateOnly(hoje.Year, hoje.Month, 1);
        var fim = ate ?? hoje;
        if (fim < inicio)
        {
            return ResultadoDeCompra.Invalido<ComprasPorFornecedorDto>("ate", "A data final não pode ser antes da inicial.");
        }

        if (fim.DayNumber - inicio.DayNumber > MaximoDeDias)
        {
            return ResultadoDeCompra.Invalido<ComprasPorFornecedorDto>("ate", $"O período vai até {MaximoDeDias} dias.");
        }

        var agrupadas = await db.Compras.AsNoTracking()
            .Where(c => c.Status == StatusDaCompra.Registrada && c.Data >= inicio && c.Data <= fim)
            .GroupBy(c => new { c.FornecedorId, c.Fornecedor.Nome })
            .Select(g => new { g.Key.FornecedorId, g.Key.Nome, Compras = g.Count(), Total = g.Sum(c => c.Total), Ultima = g.Max(c => c.Data) })
            .ToListAsync(ct);
        var linhas = agrupadas
            .OrderByDescending(l => l.Total)
            .ThenBy(l => l.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(l => new LinhaDeFornecedorDto(l.FornecedorId, l.Nome, l.Compras, l.Total, l.Ultima))
            .ToList();

        return ResultadoDeCompra.Ok(new ComprasPorFornecedorDto(inicio, fim, linhas.Sum(l => l.Compras), linhas.Sum(l => l.Total), linhas));
    }

    public async Task<ResumoDoFornecedorDto> ResumoDoFornecedorAsync(Guid fornecedorId, CancellationToken ct)
    {
        var compras = db.Compras.AsNoTracking().Where(c => c.FornecedorId == fornecedorId && c.Status == StatusDaCompra.Registrada);
        var quantidade = await compras.CountAsync(ct);
        if (quantidade == 0)
        {
            return new ResumoDoFornecedorDto(0, 0m, null);
        }

        return new ResumoDoFornecedorDto(quantidade, await compras.SumAsync(c => c.Total, ct), await compras.MaxAsync(c => (DateOnly?)c.Data, ct));
    }
}
