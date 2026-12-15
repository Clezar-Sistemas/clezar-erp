using System.Data;
using ClezarERP.Application.Financeiro.Conciliacao;
using ClezarERP.Domain.Entities.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>As contas da conciliação, sem banco: quanto se espera de um título, como repartir o valor do banco entre eles e quais grupos de títulos batem com o valor do lançamento.</summary>
internal static class CalculosDaConciliacao
{
    public const decimal Tolerancia = 0.05m;
    private const decimal ProximidadeParaSugerir = 0.05m;

    public static decimal EsperadoDoReceber(ContaReceber t) => Proporcional(t.ValorLiquidoPrevisto, t.Valor, t.ValorBaixado);

    /// <summary>O líquido previsto é do título inteiro; a parte que ainda está aberta leva a mesma proporção. Sem líquido previsto, vale o saldo.</summary>
    public static decimal Proporcional(decimal? liquidoPrevisto, decimal valor, decimal baixado)
    {
        var saldo = valor - baixado;
        return liquidoPrevisto is { } liquido && valor > 0 ? Math.Round(liquido * saldo / valor, 2, MidpointRounding.AwayFromZero) : saldo;
    }

    /// <summary>Reparte o total entre os pesos, proporcionalmente, em centavos; o resto da divisão fica no último.</summary>
    public static List<decimal> Repartir(decimal total, IReadOnlyList<decimal> pesos)
    {
        var somaDosPesos = pesos.Sum();
        var partes = new List<decimal>(pesos.Count);
        var usado = 0m;
        for (var i = 0; i < pesos.Count; i++)
        {
            var parte = i == pesos.Count - 1 ? total - usado : Math.Floor(total * pesos[i] / somaDosPesos * 100m) / 100m;
            partes.Add(parte);
            usado += parte;
        }

        return partes;
    }

    /// <summary>
    /// Procura os grupos de títulos cuja soma bate com o valor do banco: um título sozinho; os do mesmo meio e vencimento; e os do mesmo meio
    /// somados do mais antigo para o mais novo (a operadora costuma pagar o que venceu até aquele dia). Vale a soma exata (com tolerância de
    /// centavos) ou, depois, a que chega a 5% do valor; as mais próximas vêm primeiro.
    /// </summary>
    public static List<SugestaoDeConciliacaoDto> Sugerir(decimal alvo, IReadOnlyList<CandidatoDeConciliacaoDto> candidatos)
    {
        var grupos = new List<(string Descricao, List<CandidatoDeConciliacaoDto> Titulos)>();

        foreach (var c in candidatos)
        {
            grupos.Add(($"{c.Referencia} · {c.Descricao}", [c]));
        }

        foreach (var porMeio in candidatos.GroupBy(c => c.MeioDePagamento ?? ""))
        {
            var nomeDoMeio = porMeio.Key.Length == 0 ? "Sem meio" : porMeio.Key;
            foreach (var dia in porMeio.GroupBy(c => c.Vencimento).Where(g => g.Count() > 1))
            {
                grupos.Add(($"{nomeDoMeio} · vencimento {dia.Key:dd/MM/yyyy} ({dia.Count()} títulos)", [.. dia]));
            }

            var acumulado = new List<CandidatoDeConciliacaoDto>();
            foreach (var c in porMeio.OrderBy(x => x.Vencimento))
            {
                acumulado.Add(c);
                if (acumulado.Count > 1)
                {
                    grupos.Add(($"{nomeDoMeio} · tudo até {c.Vencimento:dd/MM/yyyy} ({acumulado.Count} títulos)", [.. acumulado]));
                }
            }
        }

        return [.. grupos
            .Select(g => (g.Descricao, g.Titulos, Esperado: g.Titulos.Sum(t => t.Esperado)))
            .Select(g => (g.Descricao, g.Titulos, g.Esperado, Diferenca: g.Esperado - alvo))
            .Where(g => Math.Abs(g.Diferenca) <= Tolerancia || Math.Abs(g.Diferenca) <= alvo * ProximidadeParaSugerir)
            .GroupBy(g => string.Join('|', g.Titulos.Select(t => t.Id).Order()))
            .Select(g => g.First())
            .OrderBy(g => Math.Abs(g.Diferenca)).ThenBy(g => g.Titulos.Count)
            .Take(5)
            .Select(g => new SugestaoDeConciliacaoDto(g.Descricao, [.. g.Titulos.Select(t => t.Id)], g.Titulos.Count, g.Esperado, g.Diferenca))];
    }
}
