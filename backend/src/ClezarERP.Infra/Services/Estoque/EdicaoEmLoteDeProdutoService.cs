using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>Aplica preço, categoria, selos e situação a vários produtos numa gravação só.</summary>
public sealed class EdicaoEmLoteDeProdutoService(ClezarDbContext db) : IEdicaoEmLoteDeProdutoService
{
    private const int MaximoDeSelos = 10;

    public async Task<ResultadoDaEdicaoEmLote> AplicarAsync(EdicaoEmLoteRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDaEdicaoEmLote Falha(string campo, string mensagem) => new(null, campo, mensagem);

        var ids = dados.ProdutoIds.Distinct().ToList();
        var produtos = await db.Produtos.Include(p => p.Skus).Include(p => p.Selos).Where(p => ids.Contains(p.Id)).AsSplitQuery().ToListAsync(ct);
        if (produtos.Count != ids.Count)
        {
            return Falha("produtoIds", "Algum produto não foi encontrado.");
        }

        if (dados.CategoriaId is { } categoria && !await db.Categorias.AnyAsync(c => c.Id == categoria && c.Ativo, ct))
        {
            return Falha("categoriaId", "Escolha uma categoria ativa.");
        }

        var adicionar = (dados.SelosAAdicionar ?? []).Distinct().ToList();
        var remover = (dados.SelosARemover ?? []).ToHashSet();
        if (adicionar.Count > 0 && await db.Selos.CountAsync(s => adicionar.Contains(s.Id) && s.Ativo, ct) != adicionar.Count)
        {
            return Falha("selosAAdicionar", "Escolha selos ativos.");
        }

        foreach (var produto in produtos)
        {
            AjustarPrecos(produto, dados);
            produto.CategoriaId = dados.CategoriaId ?? produto.CategoriaId;
            produto.Ativo = dados.Ativo ?? produto.Ativo;

            var saem = produto.Selos.Where(s => remover.Contains(s.SeloId)).ToList();
            var entram = adicionar.Where(id => produto.Selos.All(s => s.SeloId != id)).ToList();
            if (produto.Selos.Count - saem.Count + entram.Count > MaximoDeSelos)
            {
                return Falha("selosAAdicionar", $"{produto.Referencia} passaria de {MaximoDeSelos} selos.");
            }

            db.ProdutoSelos.RemoveRange(saem);
            db.ProdutoSelos.AddRange(entram.Select(id => new ProdutoSelo { ProdutoId = produto.Id, SeloId = id }));
            if (saem.Count > 0 || entram.Count > 0 || produto.Skus.Any(s => db.Entry(s).State == EntityState.Modified))
            {
                // Mudar só selos ou preço de tamanho também é editar o produto: muda a versão (edição concorrente).
                db.Entry(produto).Property(p => p.Nome).IsModified = true;
            }
        }

        var alterados = produtos.Count(p => db.Entry(p).State == EntityState.Modified);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Falha("produtoIds", "Algum produto mudou enquanto você editava. Confira e tente de novo.");
        }

        return new ResultadoDaEdicaoEmLote(new EdicaoEmLoteDto(alterados));
    }

    private static void AjustarPrecos(Produto produto, EdicaoEmLoteRequest dados)
    {
        if (dados.PrecoVarejo is { } varejo)
        {
            produto.PrecoVarejo = varejo.Aplicar(produto.PrecoVarejo);
        }

        if (dados.PrecoAtacado is { } atacado)
        {
            produto.PrecoAtacado = atacado.Aplicar(produto.PrecoAtacado);
        }

        // Valor novo é do produto; o percentual também corrige o que cada tamanho tem de próprio.
        foreach (var sku in produto.Skus)
        {
            if (dados.PrecoVarejo is { Tipo: TipoDeAjusteDePreco.Percentual } v && sku.PrecoVarejo is { } pv)
            {
                sku.PrecoVarejo = v.Aplicar(pv);
            }

            if (dados.PrecoAtacado is { Tipo: TipoDeAjusteDePreco.Percentual } a && sku.PrecoAtacado is { } pa)
            {
                sku.PrecoAtacado = a.Aplicar(pa);
            }
        }
    }
}
