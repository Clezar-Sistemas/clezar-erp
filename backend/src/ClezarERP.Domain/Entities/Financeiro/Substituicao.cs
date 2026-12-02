using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>
/// A troca de um ou mais títulos a receber por outros: as parcelas do cliente por um título da operadora (a venda no cartão antecipada), ou cinco
/// títulos do cliente por um ou dois (renegociação). Os títulos trocados ficam como <see cref="StatusDoTitulo.Substituido"/>, sem baixa e sem
/// mexer no extrato, e apontam para esta substituição; os novos nascem ligados a ela. A diferença entre o que entra e o que saiu é juros
/// (positiva) ou desconto (negativa) e fica registrada aqui.
/// </summary>
public sealed class Substituicao : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }

    public DateOnly Data { get; set; }

    /// <summary>Gerada pelo sistema junto com a venda no cartão (verdadeiro) ou pedida por alguém (falso).</summary>
    public bool Automatica { get; set; }

    /// <summary>A soma do saldo dos títulos que saíram.</summary>
    public decimal ValorSubstituido { get; set; }

    /// <summary>A soma do valor dos títulos que entraram.</summary>
    public decimal ValorNovo { get; set; }

    /// <summary>Quanto os novos valem a mais (juros) ou a menos (desconto, negativa) que os substituídos.</summary>
    public decimal Diferenca => ValorNovo - ValorSubstituido;

    public string? Observacao { get; set; }
}
