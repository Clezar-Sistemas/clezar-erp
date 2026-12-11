using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>
/// Quando a venda de uma entrega é cancelada, as peças que ela levou voltam a constar como prontas e ainda não entregues (continuam
/// reservadas para o cliente) e a encomenda reconfere o status. As que eram do estoque voltam para ele, separadas de novo.
/// </summary>
public sealed class OrigemEncomendaDosItensDeVenda(ClezarDbContext db, IMovimentadorDeEstoque estoque) : IOrigemDosItensDeVenda
{
    public OrigemDoItem Origem => OrigemDoItem.Encomenda;

    /// <summary>A encomenda continua entregue: só a peça entra no estoque.</summary>
    public async Task<ResultadoDeVenda<bool>> DevolverAoEstoqueAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, Guid? SkuId, int Quantidade)> itens, CancellationToken ct)
    {
        var entrada = await estoque.AplicarAsync([.. itens.Where(i => i.SkuId != null).Select(i => new MovimentoDeSku(i.SkuId!.Value, TipoDeMovimentacao.Devolucao, i.Quantidade))], Venda.OrigemDosTitulos, vendaId, "Devolução de peça de encomenda", ExigenciaDeSaldo.Nenhuma, ct);
        return entrada.Sucesso ? ResultadoDeVenda.Ok(true) : ResultadoDeVenda.Conflito<bool>();
    }

    public async Task<ResultadoDeVenda<bool>> DesfazerAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, int Quantidade)> itens, CancellationToken ct)
    {
        var ids = itens.Select(i => i.ItemDeOrigemId).ToList();
        var encomendas = await db.Encomendas.Include(e => e.Itens).Where(e => e.Itens.Any(i => ids.Contains(i.Id))).ToListAsync(ct);
        var itensDaEncomenda = encomendas.SelectMany(e => e.Itens).ToDictionary(i => i.Id);

        var aoEstoque = new List<MovimentoDeSku>();
        foreach (var (itemId, quantidade) in itens)
        {
            if (!itensDaEncomenda.TryGetValue(itemId, out var item) || item.Entregue < quantidade)
            {
                return ResultadoDeVenda.NaoPermitido<bool>("A encomenda não tem mais registrada a entrega dessas peças.");
            }

            item.Entregue -= quantidade;
            if (item.DoEstoque)
            {
                aoEstoque.Add(new MovimentoDeSku(item.SkuId!.Value, TipoDeMovimentacao.Devolucao, quantidade));
            }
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

        var devolucao = await estoque.AplicarAsync(aoEstoque, Venda.OrigemDosTitulos, vendaId, "Cancelamento de entrega de encomenda", ExigenciaDeSaldo.Nenhuma, ct);
        return devolucao.Sucesso ? ResultadoDeVenda.Ok(true) : ResultadoDeVenda.Conflito<bool>();
    }
}
