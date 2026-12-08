using ClezarERP.Application.Catalogo;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Catalogo;

/// <summary>Junta o que o catálogo mostra: a empresa e os produtos escolhidos, em seções por categoria na ordem da árvore.</summary>
public sealed class DadosDoCatalogoService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento, IReservasDeEstoque reservas) : IDadosDoCatalogoService
{
    private const string SemCategoria = "Outros produtos";

    public async Task<DadosDoCatalogoDto> MontarAsync(SelecaoDoCatalogoRequest selecao, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(selecao);
        var arvore = new ArvoreDeCategorias<Categoria>(await db.Categorias.AsNoTracking().ToListAsync(ct));

        var raizes = selecao.CategoriaIds ?? [];
        var categorias = arvore.EmOrdemDeArvore().Where(c => raizes.Any(r => arvore.EhDaSubarvore(r, c.Id))).Select(c => c.Id).ToList();
        var colecoes = selecao.ColecaoIds ?? [];
        var avulsos = selecao.ProdutoIds ?? [];

        var consulta = db.Produtos.AsNoTracking().Where(p => p.Ativo);
        if (raizes.Count > 0 || colecoes.Count > 0 || avulsos.Count > 0)
        {
            consulta = consulta.Where(p => avulsos.Contains(p.Id)
                || (p.CategoriaId != null && categorias.Contains(p.CategoriaId.Value))
                || (p.ColecaoId != null && colecoes.Contains(p.ColecaoId.Value)));
        }

        if (selecao.SomenteComEstoque)
        {
            // Disponível é o saldo menos o que está separado em encomendas.
            consulta = consulta.Where(p => p.Skus.Any(s => s.Saldo != null && s.Saldo.Quantidade > db.ItensDeEncomenda.Where(i => i.SkuId == s.Id && i.DoEstoque && i.Encomenda.Status != StatusDaEncomenda.Cancelada).Sum(i => i.Solicitada - i.Entregue)));
        }

        var produtos = await consulta
            .Include(p => p.Colecao).Include(p => p.Composicao).Include(p => p.Imagens)
            .Include(p => p.Skus).ThenInclude(s => s.Tamanho).Include(p => p.Skus).ThenInclude(s => s.Saldo)
            .Include(p => p.Selos).ThenInclude(s => s.Selo)
            .AsSplitQuery()
            .OrderBy(p => p.Referencia)
            .ToListAsync(ct);

        var separadas = await reservas.PorSkuAsync([.. produtos.SelectMany(p => p.Skus).Select(s => s.Id)], ct);
        var ordem = arvore.EmOrdemDeArvore().Select((c, posicao) => (c.Id, posicao)).ToDictionary(x => x.Id, x => x.posicao);
        var secoes = produtos
            .GroupBy(p => p.CategoriaId)
            .OrderBy(g => g.Key is { } id ? ordem[id] : int.MaxValue)
            .Select(g => new SecaoDoCatalogoDto(g.Key is { } id ? arvore.Caminho(id) ?? SemCategoria : SemCategoria, [.. g.Select(p => Mapear(p, separadas))]))
            .ToList();

        var empresaId = db.EmpresaAtual;
        var empresa = await db.Empresas.AsNoTracking().SingleAsync(e => e.Id == empresaId, ct);
        return new(new(empresa.Nome, Url(empresa.LogoChave), empresa.Cor, empresa.Whatsapp, empresa.Instagram, empresa.Endereco), secoes);
    }

    private ProdutoDoCatalogoDto Mapear(Produto p, IReadOnlyDictionary<Guid, int> separadas)
    {
        var skus = p.Skus.OrderBy(s => s.Tamanho.Ordem).ToList();
        var fotos = p.Imagens.OrderBy(i => i.Ordem).Select(i => armazenamento.UrlDe(i.Chave)).ToList();
        return new(
            p.Id,
            p.Referencia,
            p.Nome,
            p.PrecoVarejo,
            p.PrecoAtacado,
            p.Colecao?.Nome,
            p.Composicao?.Nome,
            fotos.FirstOrDefault(),
            [.. skus.Select(s => s.Tamanho.Nome)],
            [.. skus.Where(s => (s.Saldo?.Quantidade ?? 0) > separadas.GetValueOrDefault(s.Id)).Select(s => s.Tamanho.Nome)],
            [.. p.Selos.OrderBy(s => s.Selo.Nome).Select(s => new SeloDoCatalogoDto(s.Selo.Nome, Url(s.Selo.ImagemChave)))],
            [.. fotos.Skip(1)],
            p.CriadoEm);
    }

    private string? Url(string? chave) => chave is null ? null : armazenamento.UrlDe(chave);
}
