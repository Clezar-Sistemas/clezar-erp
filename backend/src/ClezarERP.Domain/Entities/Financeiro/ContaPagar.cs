using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Financeiro;

/// <summary>Dinheiro que a empresa tem a pagar. O fornecedor é opcional: aluguel, luz e imposto não têm.</summary>
public sealed class ContaPagar : Titulo
{
    public Guid? FornecedorId { get; set; }

    public Fornecedor? Fornecedor { get; set; }

    public List<BaixaDePagar> Baixas { get; set; } = [];

    public override NaturezaFinanceira Natureza => NaturezaFinanceira.Despesa;
}
