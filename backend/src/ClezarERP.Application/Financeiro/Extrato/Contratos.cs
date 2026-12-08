using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.Extrato;

/// <summary>Uma linha do extrato. <c>Valor</c> tem sinal: entrada positiva, saída negativa.</summary>
public sealed record LancamentoDto(
    Guid Id,
    DateOnly Data,
    Guid ContaBancariaId,
    string Conta,
    TipoDeLancamento Tipo,
    string Descricao,
    decimal Valor,
    string? OrigemTipo,
    Guid? OrigemId,
    Guid? TransferenciaId);

/// <summary>Quanto há em cada conta: o saldo inicial mais tudo que entrou e saiu pelo extrato.</summary>
public sealed record SaldoDaContaDto(Guid ContaBancariaId, string Nome, TipoDeConta Tipo, decimal SaldoInicial, decimal Movimento, decimal Saldo, bool Ativo);

public sealed record TransferenciaRequest(Guid ContaDeOrigemId, Guid ContaDeDestinoId, DateOnly Data, decimal Valor, string? Observacao);

/// <summary>Corrige o saldo de uma conta. <c>Valor</c> tem sinal (positivo soma, negativo tira) e o <c>Motivo</c> é obrigatório.</summary>
public sealed record AjusteRequest(Guid ContaBancariaId, DateOnly Data, decimal Valor, string Motivo);

public interface IExtratoService
{
    /// <summary>Tira da conta o dinheiro devolvido ao cliente. Participa da transação de quem chama.</summary>
    Task<ResultadoDeTitulo<bool>> LancarDevolucaoAsync(Guid contaBancariaId, DateOnly data, decimal valor, string descricao, Guid devolucaoId, CancellationToken ct);

    /// <summary>
    /// Os lançamentos, do mais novo para o mais antigo. Filtros: <c>conta</c> (id), <c>tipo</c>, <c>de</c> e <c>ate</c>
    /// (<c>aaaa-mm-dd</c>).
    /// </summary>
    Task<PaginaDeResultado<LancamentoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>O saldo de todas as contas da empresa, ativas e desativadas.</summary>
    Task<IReadOnlyList<SaldoDaContaDto>> SaldosAsync(CancellationToken ct);

    /// <summary>Tira de uma conta e põe na outra, em dois lançamentos ligados. Devolve os dois (saída primeiro).</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<LancamentoDto>>> TransferirAsync(TransferenciaRequest dados, CancellationToken ct);

    Task<ResultadoDeTitulo<LancamentoDto>> AjustarAsync(AjusteRequest dados, CancellationToken ct);
}
