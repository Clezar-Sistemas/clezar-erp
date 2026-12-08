using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Estoque;

/// <summary>
/// O lote de movimentações de um documento (venda, ficha...): confere os SKUs e o saldo, aplica tudo e grava, dentro da transação do
/// chamador. Saída, entrada e devolução apenas; ajuste e estoque inicial continuam sendo do cadastro e do <see cref="EstoqueService"/>.
/// Duas vendas ao mesmo tempo no mesmo SKU não se atropelam: a segunda a gravar recebe conflito.
/// </summary>
public sealed class MovimentadorDeEstoque(ClezarDbContext db, IReservasDeEstoque reservas) : IMovimentadorDeEstoque
{
    public async Task<ResultadoDoLote> AplicarAsync(IReadOnlyList<MovimentoDeSku> movimentos, string origemTipo, Guid origemId, string? observacao, ExigenciaDeSaldo exigencia, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(movimentos);
        ArgumentException.ThrowIfNullOrWhiteSpace(origemTipo);
        if (db.Database.CurrentTransaction is null)
        {
            // Sem ela, o saldo ficaria gravado mesmo se o documento falhasse.
            throw new InvalidOperationException("O lote de estoque precisa rodar dentro da transação que grava o documento.");
        }

        if (movimentos.Count == 0)
        {
            return ResultadoDoLote.Ok();
        }

        if (movimentos.Any(m => m.Quantidade <= 0 || m.Tipo is TipoDeMovimentacao.Ajuste or TipoDeMovimentacao.EstoqueInicial))
        {
            return ResultadoDoLote.Erro(FalhaDeLote.SkuInvalido);
        }

        var ids = movimentos.Select(m => m.SkuId).Distinct().ToList();
        if (exigencia == ExigenciaDeSaldo.Disponivel)
        {
            await reservas.TravarAsync(ct);
        }

        var skus = await db.Skus.Include(s => s.Saldo).Where(s => ids.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skus.Count != ids.Count)
        {
            return ResultadoDoLote.Erro(FalhaDeLote.SkuInvalido);
        }

        if (exigencia != ExigenciaDeSaldo.Nenhuma)
        {
            var separadas = exigencia == ExigenciaDeSaldo.Disponivel ? await reservas.PorSkuAsync(ids, ct) : new Dictionary<Guid, int>();

            // O que importa é o saldo depois do lote inteiro: o mesmo SKU em duas linhas conta uma vez só.
            var semSaldo = movimentos
                .GroupBy(m => m.SkuId)
                .Select(g => (SkuId: g.Key, Variacao: g.Sum(m => Variacao(m))))
                .Select(x => (x.SkuId, x.Variacao, Saldo: skus[x.SkuId].Saldo?.Quantidade ?? 0, Reservado: separadas.TryGetValue(x.SkuId, out var n) ? n : 0))
                .Where(x => x.Variacao < 0 && x.Saldo + x.Variacao < x.Reservado)
                .Select(x => new SkuSemSaldo(x.SkuId, x.Reservado == 0 ? x.Saldo : Math.Max(x.Saldo - x.Reservado, 0), -x.Variacao, x.Reservado))
                .ToList();
            if (semSaldo.Count > 0)
            {
                return ResultadoDoLote.Erro(FalhaDeLote.SaldoInsuficiente, semSaldo);
            }
        }

        foreach (var movimento in movimentos)
        {
            var sku = skus[movimento.SkuId];
            sku.Saldo = RegistroDeMovimento.Aplicar(db, sku.Saldo, sku.Id, movimento.Tipo, Variacao(movimento), observacao, origemTipo, origemId);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return ResultadoDoLote.Erro(FalhaDeLote.Conflito);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas primeiras movimentações do mesmo SKU ao mesmo tempo: o índice único do saldo decide.
            return ResultadoDoLote.Erro(FalhaDeLote.Conflito);
        }

        return ResultadoDoLote.Ok();
    }

    private static int Variacao(MovimentoDeSku movimento) => movimento.Tipo == TipoDeMovimentacao.Saida ? -movimento.Quantidade : movimento.Quantidade;
}
