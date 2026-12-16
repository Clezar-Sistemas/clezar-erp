using ClezarERP.Application.Estoque.Inventario;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>A contagem do estoque: o que difere vira movimentação de ajuste, tudo num lançamento só.</summary>
public sealed class InventarioService(ClezarDbContext db) : IInventarioService
{
    private const int MaximoDeItens = 5000;

    public async Task<ResultadoDoInventario> AplicarAsync(InventarioRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.Itens is not { Count: > 0 and <= MaximoDeItens } || dados.Itens.Any(i => i.Contado is < 0 or > 999_999) || dados.Itens.Select(i => i.SkuId).Distinct().Count() != dados.Itens.Count)
        {
            return Invalido($"Informe de 1 a {MaximoDeItens} tamanhos contados, sem repetir e sem quantidade negativa.");
        }

        if (dados.Observacao is { Length: > 200 })
        {
            return Invalido("A observação tem no máximo 200 letras.");
        }

        var ids = dados.Itens.Select(i => i.SkuId).ToList();
        var skus = await db.Skus.Include(s => s.Saldo).Include(s => s.Produto).Include(s => s.Tamanho).Where(s => ids.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skus.Count != ids.Count)
        {
            return Invalido("Há tamanho que não existe.");
        }

        // Uma venda no meio da contagem faria o ajuste apagar a saída dela.
        var mudaram = dados.Itens
            .Where(i => (skus[i.SkuId].Saldo?.Quantidade ?? 0) != i.SaldoVisto)
            .Select(i => $"{skus[i.SkuId].Produto.Referencia} {skus[i.SkuId].Tamanho.Nome}")
            .ToList();
        if (mudaram.Count > 0)
        {
            return new ResultadoDoInventario(null, FalhaDeInventario.Conflito, $"O saldo mudou desde a contagem: {string.Join(", ", mudaram.Take(10))}. Conte de novo esses tamanhos.");
        }

        var observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? "Ajuste de estoque" : $"Ajuste de estoque: {dados.Observacao.Trim()}";
        var diferencas = dados.Itens.Where(i => i.Contado != i.SaldoVisto).ToList();
        foreach (var item in diferencas)
        {
            var sku = skus[item.SkuId];
            sku.Saldo = RegistroDeMovimento.Aplicar(db, sku.Saldo, sku.Id, TipoDeMovimentacao.Ajuste, item.Contado - item.SaldoVisto, observacao);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex is DbUpdateConcurrencyException || ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return new ResultadoDoInventario(null, FalhaDeInventario.Conflito, "O estoque mudou enquanto os ajustes eram aplicados. Confira e tente de novo.");
        }

        return new ResultadoDoInventario(
            new InventarioDto(diferencas.Count, diferencas.Sum(i => Math.Max(i.Contado - i.SaldoVisto, 0)), diferencas.Sum(i => Math.Max(i.SaldoVisto - i.Contado, 0))),
            null);
    }

    private static ResultadoDoInventario Invalido(string mensagem) => new(null, FalhaDeInventario.Invalido, mensagem);
}
