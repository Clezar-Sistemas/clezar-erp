using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// Uma despesa que se repete todo mês (aluguel, luz, internet): o modelo de que saem as contas a pagar de cada mês. O
/// <see cref="CadastroComNome.Nome"/> é a descrição da conta ("Aluguel da loja"). Gerar cria o título de cada mês que ainda não saiu,
/// do <see cref="Inicio"/> até o mês pedido (e até o <see cref="Fim"/>, se houver); <see cref="UltimaCompetencia"/> marca até onde já foi.
/// </summary>
public sealed class ContaRecorrente : CadastroComNome
{
    public decimal Valor { get; set; }

    /// <summary>O dia do mês em que vence (1 a 31). Em mês mais curto, vence no último dia (31 vira 28, 29 ou 30).</summary>
    public int DiaDoVencimento { get; set; }

    public Guid? FornecedorId { get; set; }

    public Pessoas.Fornecedor? Fornecedor { get; set; }

    public Guid CategoriaFinanceiraId { get; set; }

    public CategoriaFinanceira CategoriaFinanceira { get; set; } = null!;

    /// <summary>O primeiro mês em que a conta existe (só o mês importa).</summary>
    public DateOnly Inicio { get; set; }

    /// <summary>O último mês em que a conta existe; vazio, não acaba.</summary>
    public DateOnly? Fim { get; set; }

    /// <summary>O mês (dia 1) do último título gerado. Vazio: nenhum ainda.</summary>
    public DateOnly? UltimaCompetencia { get; set; }

    public string? Observacao { get; set; }

    /// <summary>O vencimento de um mês: o dia pedido, ou o último do mês se ele não tem esse dia.</summary>
    public DateOnly VencimentoEm(int ano, int mes) => new(ano, mes, Math.Min(DiaDoVencimento, DateTime.DaysInMonth(ano, mes)));
}
