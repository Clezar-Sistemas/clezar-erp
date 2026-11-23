using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>
/// Quando a venda de um acerto é cancelada, as peças que ela levou voltam ao saldo da ficha (deixam de constar como vendidas) e a ficha
/// reconfere o status. O que foi devolvido ao estoque no acerto continua devolvido.
/// </summary>
public sealed class OrigemFichaDosItensDeVenda(ClezarDbContext db) : IOrigemDosItensDeVenda
{
    public OrigemDoItem Origem => OrigemDoItem.Ficha;

    public async Task<ResultadoDeVenda<bool>> DesfazerAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, int Quantidade)> itens, CancellationToken ct)
    {
        var ids = itens.Select(i => i.ItemDeOrigemId).ToList();
        var fichas = await db.Fichas.Include(f => f.Itens).Where(f => f.Itens.Any(i => ids.Contains(i.Id))).ToListAsync(ct);
        var itensDaFicha = fichas.SelectMany(f => f.Itens).ToDictionary(i => i.Id);

        foreach (var (itemId, quantidade) in itens)
        {
            if (!itensDaFicha.TryGetValue(itemId, out var item) || item.Vendida < quantidade)
            {
                return ResultadoDeVenda.NaoPermitido<bool>("A ficha não tem mais registrada a venda dessas peças.");
            }

            item.Vendida -= quantidade;
        }

        fichas.ForEach(f => f.Reavaliar());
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
