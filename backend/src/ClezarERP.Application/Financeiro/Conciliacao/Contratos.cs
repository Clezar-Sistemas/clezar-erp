using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.Conciliacao;

/// <summary>O arquivo OFX do banco, em base64 (os bytes como o banco mandou: a codificação do texto vem no cabeçalho do arquivo).</summary>
public sealed record ImportarExtratoRequest(Guid ContaBancariaId, string NomeDoArquivo, string ConteudoBase64);

public sealed record ExtratoImportadoDto(
    Guid Id,
    Guid ContaBancariaId,
    string Conta,
    string NomeDoArquivo,
    DateOnly? Inicio,
    DateOnly? Fim,
    int Transacoes,
    int Novas,
    int Repetidas,
    DateTime ImportadoEm);

public sealed record TransacaoBancariaDto(
    Guid Id,
    Guid ContaBancariaId,
    string Conta,
    DateOnly Data,
    decimal Valor,
    string Descricao,
    string Fitid,
    StatusDaTransacao Status,
    string? Motivo,
    DateOnly? ResolvidaEm);

/// <summary>Um jeito de explicar o lançamento do banco: estes títulos, juntos, valem (quase) o que o banco depositou ou debitou.</summary>
public sealed record SugestaoDeConciliacaoDto(string Descricao, IReadOnlyList<Guid> TituloIds, int Titulos, decimal Esperado, decimal Diferenca);

/// <summary>Um título em aberto que pode ser ligado ao lançamento. <c>Esperado</c> é o que deve cair na conta (no cartão, o líquido previsto).</summary>
public sealed record CandidatoDeConciliacaoDto(Guid Id, string Referencia, string Descricao, string? Pessoa, DateOnly Vencimento, decimal Saldo, decimal Esperado, string? MeioDePagamento);

/// <summary>Liga o lançamento do banco a estes títulos (a receber se o lançamento é crédito; a pagar se é débito).</summary>
public sealed record ConciliarRequest(IReadOnlyList<Guid> TituloIds);

public sealed record IgnorarRequest(string? Motivo);

/// <summary>Desfaz uma conciliação: as baixas que ela lançou são estornadas e o lançamento do banco volta a pendente.</summary>
public sealed record DesfazerRequest(string? Motivo);

/// <summary>Uma baixa que já existe (lançada à mão) e pode ser o que o banco depositou ou debitou.</summary>
public sealed record BaixaExistenteDto(Guid BaixaId, string Lado, Guid TituloId, string Referencia, string Descricao, string? Pessoa, DateOnly Data, decimal Movimentado);

/// <summary>Liga o lançamento do banco a baixas que já existem, sem lançar nada novo: a soma do que elas movimentaram tem de bater com o banco.</summary>
public sealed record VincularRequest(IReadOnlyList<Guid> BaixaIds);

/// <summary>
/// O que a conciliação fez: quantas baixas lançou e a diferença entre o esperado e o que o banco de fato movimentou. <c>Ajuste</c> positivo
/// é taxa ou desconto a mais (o banco pagou menos que o esperado); negativo é juros (pagou mais).
/// </summary>
public sealed record ResultadoDaConciliacaoDto(Guid TransacaoId, int Baixas, decimal Esperado, decimal Movimentado, decimal Ajuste);

public interface IConciliacaoService
{
    /// <summary>Lê o OFX e grava os lançamentos novos da conta. O que o sistema já conhecia (mesmo FITID) é contado e deixado como está.</summary>
    Task<ResultadoDeTitulo<ExtratoImportadoDto>> ImportarAsync(ImportarExtratoRequest dados, CancellationToken ct);

    Task<PaginaDeResultado<ExtratoImportadoDto>> ExtratosAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Filtros: <c>conta</c>, <c>status</c> e <c>data</c> (período <c>de..ate</c>). Ordem padrão: data, do mais novo ao mais antigo.</summary>
    Task<PaginaDeResultado<TransacaoBancariaDto>> TransacoesAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Combinações de títulos em aberto cuja soma bate com o lançamento (as mais próximas primeiro).</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<SugestaoDeConciliacaoDto>>> SugestoesAsync(Guid transacaoId, CancellationToken ct);

    /// <summary>Os títulos em aberto do lado do lançamento, para escolher à mão.</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<CandidatoDeConciliacaoDto>>> CandidatosAsync(Guid transacaoId, CancellationToken ct);

    /// <summary>Baixa os títulos pelo lançamento, de uma vez: a soma do que se movimenta é exatamente o valor do banco.</summary>
    Task<ResultadoDeTitulo<ResultadoDaConciliacaoDto>> ConciliarAsync(Guid transacaoId, ConciliarRequest dados, CancellationToken ct);

    /// <summary>Baixas já lançadas na conta do lançamento, de perto da data e ainda sem vínculo com o banco: para o caso de ter baixado à mão antes de importar.</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<BaixaExistenteDto>>> BaixasExistentesAsync(Guid transacaoId, CancellationToken ct);

    Task<ResultadoDeTitulo<ResultadoDaConciliacaoDto>> VincularAsync(Guid transacaoId, VincularRequest dados, CancellationToken ct);

    /// <summary>Desfaz a conciliação: estorna as baixas que ela lançou, solta as que já existiam e volta o lançamento a pendente.</summary>
    Task<ResultadoDeTitulo<TransacaoBancariaDto>> DesfazerAsync(Guid transacaoId, DesfazerRequest dados, CancellationToken ct);

    Task<ResultadoDeTitulo<TransacaoBancariaDto>> IgnorarAsync(Guid transacaoId, IgnorarRequest dados, CancellationToken ct);

    /// <summary>Volta uma transação ignorada para pendente.</summary>
    Task<ResultadoDeTitulo<TransacaoBancariaDto>> ReabrirAsync(Guid transacaoId, CancellationToken ct);
}
