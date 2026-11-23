using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>
/// Quando a venda de uma entrega é cancelada, as peças que ela levou voltam a constar como fabricadas e ainda não entregues (continuam
/// reservadas para o cliente) e a encomenda reconfere o status.
/// </summary>
public sealed class OrigemEncomendaDosItensDeVenda(ClezarDbContext db) : IOrigemDosItensDeVenda
{
    public OrigemDoItem Origem => OrigemDoItem.Encomenda;

    public async Task<ResultadoDeVenda<bool>> DesfazerAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, int Quantidade)> itens, CancellationToken ct)
    {
        var ids = itens.Select(i => i.ItemDeOrigemId).ToList();
        var encomendas = await db.Encomendas.Include(e => e.Itens).Where(e => e.Itens.Any(i => ids.Contains(i.Id))).ToListAsync(ct);
        var itensDaEncomenda = encomendas.SelectMany(e => e.Itens).ToDictionary(i => i.Id);

        foreach (var (itemId, quantidade) in itens)
        {
            if (!itensDaEncomenda.TryGetValue(itemId, out var item) || item.Entregue < quantidade)
            {
                return ResultadoDeVenda.NaoPermitido<bool>("A encomenda não tem mais registrada a entrega dessas peças.");
            }

            item.Entregue -= quantidade;
        }

        encomendas.ForEach(e => e.Reavaliar());
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return ResultadoDeVenda.Conflito<bool>();
        }

        return ResultadoDeVenda.Ok(true);
    }
}
