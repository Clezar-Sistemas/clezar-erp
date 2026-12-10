using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Infra.Services.Financeiro;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>O que faz duas linhas serem o mesmo item: o SKU (ou, sob medida, a descrição e o tamanho) e se vem do estoque.</summary>
internal readonly record struct ChaveDoItem(Guid? SkuId, bool DoEstoque, string? Descricao, string? Tamanho)
{
    public static ChaveDoItem De(ItemDeEncomendaRequest i) =>
        i.SkuId is not null ? new(i.SkuId, i.DoEstoque, null, null) : new(null, false, Limpar(i.Descricao), Limpar(i.Tamanho));

    public static ChaveDoItem De(ItemDeEncomenda i) => new(i.SkuId, i.DoEstoque, i.Descricao, i.TamanhoLivre);

    /// <summary>A observação das linhas juntadas numa só.</summary>
    public static string? Observacoes(IEnumerable<ItemDeEncomendaRequest> linhas)
    {
        var textos = linhas.Select(l => Limpar(l.Observacao)).Where(t => t is not null).Distinct().ToList();
        return textos.Count == 0 ? null : Texto.Limitar(string.Join("; ", textos), 300);
    }

    private static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
}
