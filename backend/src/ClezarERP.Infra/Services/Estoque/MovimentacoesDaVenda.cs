using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Fichas;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// Buscar "VEN-000001" nas movimentações rastreia a venda: o que ela mesma moveu e o que moveram as encomendas e as fichas de onde as
/// peças vieram (a peça de ficha saiu no envio, não na venda). Só vale com o prefixo, para um número solto continuar sendo texto.
/// </summary>
internal static class MovimentacoesDaVenda
{
    public static async Task<(IQueryable<MovimentacaoEstoque> Origem, ParametrosDeListagem Parametros)> AplicarAsync(ClezarDbContext db, IQueryable<MovimentacaoEstoque> origem, ParametrosDeListagem parametros, CancellationToken ct)
    {
        var prefixo = TipoDeNumeracao.Venda.PrefixoPadrao();
        if (parametros.Busca?.Trim().StartsWith(prefixo, StringComparison.OrdinalIgnoreCase) != true
            || !Referencia.TentarInterpretar(parametros.Busca, prefixo, out var numero)
            || await db.Vendas.Where(v => v.Numero == numero).Select(v => (Guid?)v.Id).FirstOrDefaultAsync(ct) is not { } vendaId)
        {
            return (origem, parametros);
        }

        var itens = db.ItensDeVenda.Where(i => i.VendaId == vendaId && i.OrigemItemId != null).Select(i => i.OrigemItemId!.Value);
        var encomendas = db.Encomendas.Where(e => e.Itens.Any(i => itens.Contains(i.Id))).Select(e => e.Id);
        var fichas = db.Fichas.Where(f => f.Itens.Any(i => itens.Contains(i.Id))).Select(f => f.Id);

        return (origem.Where(m =>
                (m.OrigemTipo == Venda.OrigemDosTitulos && m.OrigemId == vendaId)
                || (m.OrigemTipo == Encomenda.OrigemDosTitulos && encomendas.Contains(m.OrigemId!.Value))
                || (m.OrigemTipo == FichaService.Origem && fichas.Contains(m.OrigemId!.Value))),
            parametros with { Busca = null });
    }
}
