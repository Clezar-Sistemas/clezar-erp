using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>
/// Quando a venda de um acerto é cancelada, as peças que ela levou voltam ao saldo da ficha (deixam de constar como vendidas) e a ficha
/// reconfere o status. O que foi devolvido ao estoque no acerto continua devolvido.
/// </summary>
public sealed class OrigemFichaDosItensDeVenda(ClezarDbContext db, IMovimentadorDeEstoque estoque) : IOrigemDosItensDeVenda
{
    public OrigemDoItem Origem => OrigemDoItem.Ficha;

    /// <summary>A peça deixa de constar como vendida e passa a devolvida: o revendedor não a tem mais, ela está no estoque.</summary>
    public async Task<ResultadoDeVenda<bool>> DevolverAoEstoqueAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, Guid? SkuId, int Quantidade)> itens, CancellationToken ct)
    {
        var ids = itens.Select(i => i.ItemDeOrigemId).ToList();
        var daFicha = await db.Fichas.Include(f => f.Itens).Where(f => f.Itens.Any(i => ids.Contains(i.Id))).SelectMany(f => f.Itens).ToDictionaryAsync(i => i.Id, ct);

        foreach (var (itemId, _, quantidade) in itens)
        {
            if (!daFicha.TryGetValue(itemId, out var item) || item.Vendida < quantidade)
            {
                return ResultadoDeVenda.NaoPermitido<bool>("A ficha não tem mais registrada a venda dessas peças.");
            }

            item.Vendida -= quantidade;
            item.Devolvida += quantidade;
        }

        var entrada = await estoque.AplicarAsync([.. itens.Select(i => new MovimentoDeSku(i.SkuId!.Value, TipoDeMovimentacao.Devolucao, i.Quantidade))], Venda.OrigemDosTitulos, vendaId, "Devolução de peça de ficha", ExigenciaDeSaldo.Nenhuma, ct);
        if (!entrada.Sucesso)
        {
            return ResultadoDeVenda.Conflito<bool>();
        }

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

    /// <summary>
    /// A venda deixa de valer e o revendedor volta a ter as peças. Se a ficha delas já foi sucedida por outra, elas vão para a ficha ativa
    /// (no preço com que saíram), para ele não ficar com duas; senão a ficha reabre.
    /// </summary>
    public async Task<ResultadoDeVenda<bool>> DesfazerAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, int Quantidade)> itens, CancellationToken ct)
    {
        var ids = itens.Select(i => i.ItemDeOrigemId).ToList();
        var fichas = await db.Fichas.Include(f => f.Itens).Where(f => f.Itens.Any(i => ids.Contains(i.Id))).ToListAsync(ct);
        var itensDaFicha = fichas.SelectMany(f => f.Itens).ToDictionary(i => i.Id);
        var sucessoras = new Dictionary<Guid, Ficha>();
        foreach (var ficha in fichas.Where(f => f.Status == StatusDaFicha.Finalizada))
        {
            if (await FichaAtivaDoRevendedor.BuscarAsync(db, ficha.RevendedorId, [ficha.Id], ct) is { } ativa)
            {
                sucessoras[ficha.Id] = await db.Fichas.Include(f => f.Itens).FirstAsync(f => f.Id == ativa.Id, ct);
            }
        }

        foreach (var (itemId, quantidade) in itens)
        {
            if (!itensDaFicha.TryGetValue(itemId, out var item) || item.Vendida < quantidade)
            {
                return ResultadoDeVenda.NaoPermitido<bool>("A ficha não tem mais registrada a venda dessas peças.");
            }

            item.Vendida -= quantidade;
            if (sucessoras.TryGetValue(item.FichaId, out var sucessora))
            {
                item.Transferida += quantidade;
                db.ItensDeFicha.Add(new ItemDeFicha { FichaId = sucessora.Id, Ordem = sucessora.Itens.Max(i => i.Ordem) + 1, SkuId = item.SkuId, Enviada = quantidade, PrecoUnitario = item.PrecoUnitario });
            }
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
