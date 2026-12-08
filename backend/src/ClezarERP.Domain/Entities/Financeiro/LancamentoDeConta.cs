using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

public enum TipoDeLancamento
{
    /// <summary>Recebimento ou pagamento de um título.</summary>
    Baixa,

    /// <summary>O lançamento contrário de uma baixa estornada: devolve à conta o que a baixa moveu.</summary>
    Estorno,

    /// <summary>Dinheiro que sai de uma conta e entra em outra: dois lançamentos com a mesma <see cref="LancamentoDeConta.TransferenciaId"/>.</summary>
    Transferencia,

    /// <summary>Correção do saldo, com motivo (diferença de caixa, tarifa, rendimento).</summary>
    Ajuste,

    /// <summary>Dinheiro devolvido ao cliente numa devolução de venda.</summary>
    Devolucao,
}

/// <summary>
/// Uma linha do extrato de uma conta, que nunca é editada nem apagada (para corrigir, lança-se outro). <see cref="Valor"/> tem sinal:
/// entrada é positivo, saída é negativo. O saldo da conta é o saldo inicial mais a soma dos lançamentos.
/// </summary>
public sealed class LancamentoDeConta : EntidadeTenant
{
    public Guid ContaBancariaId { get; set; }

    public ContaBancaria ContaBancaria { get; set; } = null!;

    public DateOnly Data { get; set; }

    public decimal Valor { get; set; }

    public TipoDeLancamento Tipo { get; set; }

    public string Descricao { get; set; } = "";

    /// <summary>Quando é baixa: o tipo da baixa e o id dela.</summary>
    public string? OrigemTipo { get; set; }

    public Guid? OrigemId { get; set; }

    /// <summary>Os dois lados de uma transferência.</summary>
    public Guid? TransferenciaId { get; set; }
}
