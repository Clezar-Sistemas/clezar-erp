using ClezarERP.Application.Financeiro.Titulos;

namespace ClezarERP.Application.Financeiro.Consultas;

/// <summary>
/// Os totais de uma lista de títulos (com os mesmos filtros dela): quanto está <b>aberto</b> (saldo de título aberto ou parcial), quanto
/// disso já <b>venceu</b> e quanto está <b>a vencer</b>, e quanto já foi <b>quitado</b> (valor baixado dos títulos quitados).
/// </summary>
public sealed record TotaisDeTitulosDto(decimal Aberto, decimal Vencido, decimal AVencer, decimal Quitado, int Quantidade);

public sealed record DiaDoFluxoDto(DateOnly Data, decimal AReceber, decimal APagar, decimal Saldo, decimal SaldoAcumulado);

/// <summary>
/// O fluxo de caixa projetado, dia a dia, do que está aberto: o que se espera receber e pagar em cada vencimento e o saldo acumulado a
/// partir do saldo de hoje das contas ativas. O que já venceu e continua aberto não cai em nenhum dia: vem à parte (<c>AtrasadoAReceber</c>,
/// <c>AtrasadoAPagar</c>).
/// </summary>
public sealed record FluxoDeCaixaDto(
    DateOnly De,
    DateOnly Ate,
    decimal SaldoAtual,
    decimal AtrasadoAReceber,
    decimal AtrasadoAPagar,
    decimal TotalAReceber,
    decimal TotalAPagar,
    decimal SaldoProjetado,
    IReadOnlyList<DiaDoFluxoDto> Dias);

/// <summary>O que o cartão deve cair num dia, por meio de pagamento: bruto, taxa e o líquido previsto (a parte ainda em aberto).</summary>
public sealed record DiaDaAgendaDoCartaoDto(DateOnly Data, Guid? MeioDePagamentoId, string MeioDePagamento, int Titulos, decimal Bruto, decimal Taxa, decimal Liquido);

public sealed record AgendaDoCartaoDto(DateOnly De, DateOnly Ate, decimal TotalBruto, decimal TotalTaxa, decimal TotalLiquido, IReadOnlyList<DiaDaAgendaDoCartaoDto> Dias);

/// <summary>A posição de uma pessoa com a empresa: o que ela deve (se for cliente ou revendedor) e o que a empresa deve a ela (se for fornecedor).</summary>
public sealed record PosicaoFinanceiraDto(
    Guid PessoaId,
    decimal AReceberAberto,
    decimal AReceberVencido,
    decimal JaRecebido,
    decimal APagarAberto,
    decimal APagarVencido,
    decimal JaPago);

/// <summary>Uma linha do resultado: a categoria (com o caminho: "Despesas › Pessoal › Salários") e quanto se recebeu ou pagou nela.</summary>
public sealed record LinhaDoResultadoDto(Guid? CategoriaId, string Categoria, decimal Valor);

/// <summary>
/// O resultado do período pelo regime de <b>caixa</b>: o que entrou e saiu de fato (pelas baixas, pela data da baixa), por categoria.
/// Receita e despesa contam o que se moveu (valor + juros + multa - desconto); a taxa que as operadoras reteram vem à parte.
/// <c>Resultado</c> é receitas menos taxas menos despesas.
/// </summary>
public sealed record ResultadoPorCategoriaDto(
    DateOnly De,
    DateOnly Ate,
    decimal TotalReceitas,
    decimal TotalTaxas,
    decimal TotalDespesas,
    decimal Resultado,
    IReadOnlyList<LinhaDoResultadoDto> Receitas,
    IReadOnlyList<LinhaDoResultadoDto> Despesas);

public interface IConsultasFinanceirasService
{
    /// <summary>Resultado por categoria no período (padrão: do começo do mês até hoje). Máximo de 366 dias.</summary>
    Task<ResultadoDeTitulo<ResultadoPorCategoriaDto>> ResultadoPorCategoriaAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    /// <summary>Fluxo de caixa do período (padrão: hoje até 30 dias). Máximo de 366 dias.</summary>
    Task<ResultadoDeTitulo<FluxoDeCaixaDto>> FluxoDeCaixaAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    /// <summary>Agenda de recebimento do cartão no período (padrão: hoje até 30 dias): títulos em aberto de meios de cartão, por dia e meio.</summary>
    Task<ResultadoDeTitulo<AgendaDoCartaoDto>> AgendaDoCartaoAsync(DateOnly? de, DateOnly? ate, CancellationToken ct);

    Task<PosicaoFinanceiraDto> PosicaoDaPessoaAsync(Guid pessoaId, CancellationToken ct);
}
