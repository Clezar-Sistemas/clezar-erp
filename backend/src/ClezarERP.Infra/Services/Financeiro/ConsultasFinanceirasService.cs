using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// As consultas do Financeiro que juntam títulos e contas: o fluxo de caixa projetado, a agenda de recebimento do cartão e a posição
/// de uma pessoa. São só leitura e só olham o que está aberto (saldo dos títulos abertos e parciais).
/// </summary>
public sealed class ConsultasFinanceirasService(ClezarDbContext db, TimeProvider relogio) : IConsultasFinanceirasService
{
    private const int DiasPadrao = 30;
    private const int MaximoDeDias = 366;

    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    public async Task<ResultadoDeTitulo<FluxoDeCaixaDto>> FluxoDeCaixaAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var (inicio, fim, erro) = Periodo(de, ate);
        if (erro is not null)
        {
            return ResultadoDeTitulo.Invalido<FluxoDeCaixaDto>(erro.Value.Campo, erro.Value.Mensagem);
        }

        var saldoInicial = await db.ContasBancarias.AsNoTracking().Where(c => c.Ativo).SumAsync(c => (decimal?)c.SaldoInicial, ct) ?? 0m;
        var movimento = await db.LancamentosDeConta.AsNoTracking().Where(l => l.ContaBancaria.Ativo).SumAsync(l => (decimal?)l.Valor, ct) ?? 0m;
        var saldoAtual = saldoInicial + movimento;

        var receber = await db.ContasAReceber.AsNoTracking()
            .Where(t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento <= fim)
            .Select(t => new { t.Vencimento, Saldo = t.Valor - t.ValorBaixado })
            .ToListAsync(ct);
        var pagar = await db.ContasAPagar.AsNoTracking()
            .Where(t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento <= fim)
            .Select(t => new { t.Vencimento, Saldo = t.Valor - t.ValorBaixado })
            .ToListAsync(ct);

        var recebePorDia = receber.Where(t => t.Vencimento >= inicio).GroupBy(t => t.Vencimento).ToDictionary(g => g.Key, g => g.Sum(t => t.Saldo));
        var pagaPorDia = pagar.Where(t => t.Vencimento >= inicio).GroupBy(t => t.Vencimento).ToDictionary(g => g.Key, g => g.Sum(t => t.Saldo));

        var dias = new List<DiaDoFluxoDto>();
        var acumulado = saldoAtual;
        for (var dia = inicio; dia <= fim; dia = dia.AddDays(1))
        {
            var entra = recebePorDia.GetValueOrDefault(dia);
            var sai = pagaPorDia.GetValueOrDefault(dia);
            acumulado += entra - sai;
            dias.Add(new DiaDoFluxoDto(dia, entra, sai, entra - sai, acumulado));
        }

        return ResultadoDeTitulo.Ok(new FluxoDeCaixaDto(
            inicio,
            fim,
            saldoAtual,
            receber.Where(t => t.Vencimento < inicio).Sum(t => t.Saldo),
            pagar.Where(t => t.Vencimento < inicio).Sum(t => t.Saldo),
            recebePorDia.Values.Sum(),
            pagaPorDia.Values.Sum(),
            acumulado,
            dias));
    }

    public async Task<ResultadoDeTitulo<ResultadoPorCategoriaDto>> ResultadoPorCategoriaAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var hoje = Hoje;
        var (inicio, fim, erro) = Periodo(de ?? new DateOnly(hoje.Year, hoje.Month, 1), ate ?? hoje);
        if (erro is not null)
        {
            return ResultadoDeTitulo.Invalido<ResultadoPorCategoriaDto>(erro.Value.Campo, erro.Value.Mensagem);
        }

        var categorias = await db.CategoriasFinanceiras.AsNoTracking().Select(c => new { c.Id, c.Nome, c.ParentId }).ToListAsync(ct);
        var porId = categorias.ToDictionary(c => c.Id);
        string Caminho(Guid? id)
        {
            if (id is not { } atual || !porId.ContainsKey(atual))
            {
                return "Sem categoria";
            }

            var nomes = new List<string>();
            for (Guid? passo = atual; passo is { } p && porId.TryGetValue(p, out var c); passo = c.ParentId)
            {
                nomes.Insert(0, c.Nome);
            }

            return string.Join(" › ", nomes);
        }

        // Baixas de pé (não estornadas) na data do período; a categoria é a do título.
        var recebidas = await db.BaixasDeReceber.AsNoTracking()
            .Where(b => b.EstornadaEm == null && b.Data >= inicio && b.Data <= fim)
            .Select(b => new { b.ContaReceber.CategoriaFinanceiraId, Movido = b.Valor + b.Juros + b.Multa - b.Desconto, b.Taxa })
            .ToListAsync(ct);
        var pagas = await db.BaixasDePagar.AsNoTracking()
            .Where(b => b.EstornadaEm == null && b.Data >= inicio && b.Data <= fim)
            .Select(b => new { b.ContaPagar.CategoriaFinanceiraId, Movido = b.Valor + b.Juros + b.Multa - b.Desconto })
            .ToListAsync(ct);

        IReadOnlyList<LinhaDoResultadoDto> Linhas<T>(IEnumerable<T> baixas, Func<T, Guid?> categoria, Func<T, decimal> valor) =>
            [.. baixas.GroupBy(categoria).Select(g => new LinhaDoResultadoDto(g.Key, Caminho(g.Key), g.Sum(valor))).OrderBy(l => l.Categoria, StringComparer.CurrentCultureIgnoreCase)];

        var devolvido = await db.DevolucoesDeVenda.AsNoTracking().Where(d => d.Data >= inicio && d.Data <= fim).SumAsync(d => (decimal?)d.ValorEstornado, ct) ?? 0m;
        var receitas = Linhas(recebidas, b => b.CategoriaFinanceiraId, b => b.Movido);
        var despesas = Linhas(pagas, b => b.CategoriaFinanceiraId, b => b.Movido);
        if (devolvido > 0)
        {
            // O dinheiro devolvido não passa por título: entra como uma linha própria.
            despesas = [.. despesas, new LinhaDoResultadoDto(null, "Devoluções de venda", devolvido)];
        }

        var totalReceitas = receitas.Sum(l => l.Valor);
        var totalTaxas = recebidas.Sum(b => b.Taxa);
        var totalDespesas = despesas.Sum(l => l.Valor);
        return ResultadoDeTitulo.Ok(new ResultadoPorCategoriaDto(inicio, fim, totalReceitas, totalTaxas, totalDespesas, totalReceitas - totalTaxas - totalDespesas, receitas, despesas));
    }

    public async Task<ResultadoDeTitulo<AgendaDoCartaoDto>> AgendaDoCartaoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct)
    {
        var (inicio, fim, erro) = Periodo(de, ate);
        if (erro is not null)
        {
            return ResultadoDeTitulo.Invalido<AgendaDoCartaoDto>(erro.Value.Campo, erro.Value.Mensagem);
        }

        var titulos = await db.ContasAReceber.AsNoTracking()
            .Where(t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial)
                && t.Vencimento >= inicio && t.Vencimento <= fim
                && t.MeioDePagamento != null && (t.MeioDePagamento.Tipo == MetodoDePagamento.CartaoDeCredito || t.MeioDePagamento.Tipo == MetodoDePagamento.CartaoDeDebito))
            .Select(t => new { t.Vencimento, t.MeioDePagamentoId, Meio = t.MeioDePagamento!.Nome, t.Valor, t.ValorBaixado, t.ValorLiquidoPrevisto })
            .ToListAsync(ct);

        var dias = titulos
            .GroupBy(t => (t.Vencimento, t.MeioDePagamentoId, t.Meio))
            .Select(g =>
            {
                var bruto = g.Sum(t => t.Valor - t.ValorBaixado);
                // O líquido previsto é do título inteiro: a parte ainda em aberto leva a mesma proporção.
                var liquido = g.Sum(t => t.ValorLiquidoPrevisto is { } previsto && t.Valor > 0 ? Math.Round(previsto * (t.Valor - t.ValorBaixado) / t.Valor, 2, MidpointRounding.AwayFromZero) : t.Valor - t.ValorBaixado);
                return new DiaDaAgendaDoCartaoDto(g.Key.Vencimento, g.Key.MeioDePagamentoId, g.Key.Meio, g.Count(), bruto, bruto - liquido, liquido);
            })
            .OrderBy(d => d.Data).ThenBy(d => d.MeioDePagamento, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        return ResultadoDeTitulo.Ok(new AgendaDoCartaoDto(inicio, fim, dias.Sum(d => d.Bruto), dias.Sum(d => d.Taxa), dias.Sum(d => d.Liquido), dias));
    }

    public async Task<PosicaoFinanceiraDto> PosicaoDaPessoaAsync(Guid pessoaId, CancellationToken ct)
    {
        var hoje = Hoje;
        var receber = await db.ContasAReceber.AsNoTracking()
            .Where(t => t.ClienteId == pessoaId || t.RevendedorId == pessoaId)
            // O que a operadora paga não é dívida da pessoa.
            .Select(t => new { t.Status, t.Vencimento, t.Valor, t.ValorBaixado, DaOperadora = t.OperadoraId != null })
            .ToListAsync(ct);
        var pagar = await db.ContasAPagar.AsNoTracking()
            .Where(t => t.FornecedorId == pessoaId)
            .Select(t => new { t.Status, t.Vencimento, t.Valor, t.ValorBaixado })
            .ToListAsync(ct);

        static bool EmAberto(StatusDoTitulo status) => status is StatusDoTitulo.Aberto or StatusDoTitulo.Parcial;

        return new PosicaoFinanceiraDto(
            pessoaId,
            receber.Where(t => !t.DaOperadora && EmAberto(t.Status)).Sum(t => t.Valor - t.ValorBaixado),
            receber.Where(t => !t.DaOperadora && EmAberto(t.Status) && t.Vencimento < hoje).Sum(t => t.Valor - t.ValorBaixado),
            receber.Where(t => t.Status != StatusDoTitulo.Cancelado).Sum(t => t.ValorBaixado),
            pagar.Where(t => EmAberto(t.Status)).Sum(t => t.Valor - t.ValorBaixado),
            pagar.Where(t => EmAberto(t.Status) && t.Vencimento < hoje).Sum(t => t.Valor - t.ValorBaixado),
            pagar.Where(t => t.Status != StatusDoTitulo.Cancelado).Sum(t => t.ValorBaixado));
    }

    /// <summary>O período pedido: sem datas, de hoje a 30 dias; o fim não vem antes do começo e não passa de 366 dias.</summary>
    private (DateOnly Inicio, DateOnly Fim, (string Campo, string Mensagem)? Erro) Periodo(DateOnly? de, DateOnly? ate)
    {
        var inicio = de ?? Hoje;
        var fim = ate ?? inicio.AddDays(DiasPadrao);
        if (fim < inicio)
        {
            return (inicio, fim, ("ate", "A data final não pode ser antes da inicial."));
        }

        return fim.DayNumber - inicio.DayNumber >= MaximoDeDias
            ? (inicio, fim, ("ate", $"O período vai até {MaximoDeDias} dias."))
            : (inicio, fim, null);
    }
}
