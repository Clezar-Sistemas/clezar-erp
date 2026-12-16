using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>Buscar "ENC-000001" nas vendas traz as que entregaram peças da encomenda. Só vale com o prefixo, como nas movimentações.</summary>
internal static class VendasDaEncomenda
{
    public static async Task<(IQueryable<Venda> Origem, ParametrosDeListagem Parametros)> AplicarAsync(ClezarDbContext db, IQueryable<Venda> origem, ParametrosDeListagem parametros, CancellationToken ct)
    {
        var prefixo = TipoDeNumeracao.Encomenda.PrefixoPadrao();
        if (parametros.Busca?.Trim().StartsWith(prefixo, StringComparison.OrdinalIgnoreCase) != true
            || !Referencia.TentarInterpretar(parametros.Busca, prefixo, out var numero)
            || !await db.Encomendas.AnyAsync(e => e.Numero == numero, ct))
        {
            return (origem, parametros);
        }

        var itens = db.Encomendas.Where(e => e.Numero == numero).SelectMany(e => e.Itens).Select(i => i.Id);
        return (origem.Where(v => v.Itens.Any(i => i.Origem == OrigemDoItem.Encomenda && itens.Contains(i.OrigemItemId!.Value))), parametros with { Busca = null });
    }
}
