using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Encomendas;
using ClezarERP.Infra.Services.Fichas;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>De quais encomendas e fichas vieram as peças de cada venda, para a lista apontar o documento.</summary>
internal static class DocumentosDasVendas
{
    public static async Task<ILookup<Guid, DocumentoDaVendaDto>> ObterAsync(ClezarDbContext db, IReadOnlyList<Guid> vendaIds, CancellationToken ct)
    {
        var itens = db.ItensDeVenda.AsNoTracking().Where(i => vendaIds.Contains(i.VendaId) && i.OrigemItemId != null);

        var encomendas = await itens.Where(i => i.Origem == OrigemDoItem.Encomenda)
            .SelectMany(i => db.Encomendas.Where(e => e.Itens.Any(x => x.Id == i.OrigemItemId)), (i, e) => new { i.VendaId, e.Id, e.Numero })
            .Distinct()
            .ToListAsync(ct);
        var fichas = await itens.Where(i => i.Origem == OrigemDoItem.Ficha)
            .SelectMany(i => db.Fichas.Where(f => f.Itens.Any(x => x.Id == i.OrigemItemId)), (i, f) => new { i.VendaId, f.Id, f.Numero })
            .Distinct()
            .ToListAsync(ct);

        return encomendas.OrderBy(e => e.Numero)
            .Select(e => (e.VendaId, Documento: new DocumentoDaVendaDto(OrigemDoItem.Encomenda, e.Id, ApresentacaoDaEncomenda.Referenciar(e.Numero))))
            .Concat(fichas.OrderBy(f => f.Numero).Select(f => (f.VendaId, Documento: new DocumentoDaVendaDto(OrigemDoItem.Ficha, f.Id, ApresentacaoDaFicha.Referenciar(f.Numero)))))
            .ToLookup(d => d.VendaId, d => d.Documento);
    }
}
