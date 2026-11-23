using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Numeracao;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Listagem;

/// <summary>
/// A busca que é o número de um documento ("VEN-000001", "ven-1" ou "1") e existe como documento vira filtro por esse número, em vez de
/// busca por texto. Se não existe documento com o número, a busca segue normal (por exemplo, "123" acha a nota 123 do fornecedor).
/// </summary>
public static class BuscaPorNumero
{
    public static async Task<(IQueryable<T> Origem, ParametrosDeListagem Parametros)> AplicarAsync<T>(IQueryable<T> origem, ParametrosDeListagem parametros, TipoDeNumeracao tipo, CancellationToken ct)
        where T : class, IEntidadeNumerada
    {
        ArgumentNullException.ThrowIfNull(origem);
        ArgumentNullException.ThrowIfNull(parametros);

        if (Referencia.TentarInterpretar(parametros.Busca, tipo.PrefixoPadrao(), out var numero) && await origem.AnyAsync(e => e.Numero == numero, ct))
        {
            return (origem.Where(e => e.Numero == numero), parametros with { Busca = null });
        }

        return (origem, parametros);
    }
}
