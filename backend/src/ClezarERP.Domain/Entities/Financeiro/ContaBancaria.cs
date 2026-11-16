using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Financeiro;

public enum TipoDeConta
{
    /// <summary>Dinheiro em espécie, guardado na empresa. Não tem banco, agência nem número.</summary>
    Caixa,

    ContaCorrente,
}

/// <summary>
/// Onde o dinheiro da empresa está: uma conta no banco ou o caixa. O <see cref="CadastroComNome.Nome"/> é o apelido
/// ("Itaú PJ", "Caixa da loja"). O saldo atual vem do extrato da conta (fase seguinte); aqui só o inicial.
/// </summary>
public sealed class ContaBancaria : CadastroComNome
{
    public TipoDeConta Tipo { get; set; }

    public Guid? BancoId { get; set; }

    public Banco? Banco { get; set; }

    public string? Agencia { get; set; }

    public string? Numero { get; set; }

    public decimal SaldoInicial { get; set; }
}
