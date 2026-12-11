using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.Titulos;

public sealed record ContaReceberDto(
    Guid Id,
    long Numero,
    string Referencia,
    string Descricao,
    int Parcela,
    int TotalDeParcelas,
    DateOnly Vencimento,
    decimal Valor,
    decimal ValorBaixado,
    decimal Saldo,
    StatusDoTitulo Status,
    bool Atrasado,
    Guid? ClienteId,
    Guid? RevendedorId,
    Guid? OperadoraId,
    string Pessoa,
    Guid? CategoriaFinanceiraId,
    string? Categoria,
    Guid? MeioDePagamentoId,
    string? MeioDePagamento,
    BandeiraDeCartao? Bandeira,
    int? ParcelasNoCartao,
    decimal? TaxaPercentual,
    decimal? ValorLiquidoPrevisto,
    string? OrigemTipo,
    Guid? OrigemId,
    string? Observacao,
    Guid? SubstituicaoId,
    string? SubstituicaoReferencia,
    Guid? SubstituicaoDeOrigemId,
    string? SubstituicaoDeOrigemReferencia,
    string Pagador = "",
    decimal Troco = 0m);

public sealed record ContaPagarDto(
    Guid Id,
    long Numero,
    string Referencia,
    string Descricao,
    int Parcela,
    int TotalDeParcelas,
    DateOnly Vencimento,
    decimal Valor,
    decimal ValorBaixado,
    decimal Saldo,
    StatusDoTitulo Status,
    bool Atrasado,
    Guid? FornecedorId,
    string? Fornecedor,
    Guid? CategoriaFinanceiraId,
    string? Categoria,
    string? OrigemTipo,
    Guid? OrigemId,
    string? Observacao,
    string? MeioDePagamento = null);

/// <summary>
/// Lança uma conta a receber, de um cliente <b>ou</b> de um revendedor. <c>Parcelas</c> é em quantas vezes o cliente combinou pagar.
/// O vencimento sai de <c>PrimeiroVencimento</c> e, sem ele, da <c>Emissao</c> mais o prazo do meio de pagamento (em dias úteis). Se
/// o meio recebe tudo de uma vez (cartão com antecipação), vira um título só; senão, um por parcela. No cartão, a taxa da bandeira e
/// das parcelas é copiada para o título.
/// </summary>
public sealed record ContaReceberRequest(
    Guid? ClienteId,
    Guid? RevendedorId,
    string Descricao,
    decimal Valor,
    int Parcelas,
    DateOnly Emissao,
    DateOnly? PrimeiroVencimento,
    Guid? MeioDePagamentoId,
    BandeiraDeCartao? Bandeira,
    Guid? CategoriaFinanceiraId,
    string? Observacao,
    bool RepassarTaxaAoCliente = false);

/// <summary>Um dos títulos que entram numa substituição: quanto vale, quando vence e, se quiser, a descrição (sem ela, "Substituição SUB-…").</summary>
public sealed record NovoTituloDaSubstituicao(decimal Valor, DateOnly Vencimento, string? Descricao);

/// <summary>
/// Troca títulos a receber por outros. Os <c>TitulosIds</c> precisam estar abertos ou parciais e ser todos da mesma pessoa (cliente, revendedor
/// ou operadora); o saldo deles passa para os <c>Novos</c>. Os novos são da mesma pessoa, ou da <c>OperadoraId</c> quando informada (o cliente
/// deixa de dever e a operadora passa a dever). A diferença entre a soma dos novos e a dos saldos é juros (se sobra) ou desconto (se falta)
/// e fica registrada. Os trocados viram Substituído, sem baixa nem lançamento no extrato.
/// </summary>
public sealed record SubstituicaoRequest(
    DateOnly Data,
    IReadOnlyList<Guid> TitulosIds,
    IReadOnlyList<NovoTituloDaSubstituicao> Novos,
    Guid? OperadoraId,
    string? Observacao);

public sealed record SubstituicaoDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly Data,
    bool Automatica,
    decimal ValorSubstituido,
    decimal ValorNovo,
    decimal Diferenca,
    string? Observacao,
    IReadOnlyList<ContaReceberDto> Substituidos,
    IReadOnlyList<ContaReceberDto> Novos);

/// <summary>
/// Lança uma conta a pagar. Com <c>CondicaoDePagamentoId</c> (30/60/90), as parcelas e os vencimentos vêm dela a partir da
/// <c>Emissao</c>; sem ela, vale <c>Parcelas</c> (mensais) a partir de <c>PrimeiroVencimento</c>.
/// </summary>
public sealed record ContaPagarRequest(
    Guid? FornecedorId,
    string Descricao,
    decimal Valor,
    int? Parcelas,
    DateOnly Emissao,
    DateOnly? PrimeiroVencimento,
    Guid? CondicaoDePagamentoId,
    Guid CategoriaFinanceiraId,
    string? Observacao);

/// <summary>
/// Um recebimento ou pagamento. <c>Valor</c> abate o título; juros e multa somam e desconto subtrai do dinheiro que se move.
/// <c>Taxa</c> só vale em conta a receber (o que a operadora reteve); vazia, usa a taxa copiada no título.
/// </summary>
public sealed record BaixaRequest(
    DateOnly Data,
    decimal Valor,
    decimal Juros,
    decimal Multa,
    decimal Desconto,
    decimal? Taxa,
    Guid ContaBancariaId,
    Guid? MeioDePagamentoId,
    string? Observacao,
    decimal? Troco = null);

public sealed record BaixaDto(
    Guid Id,
    DateOnly Data,
    decimal Valor,
    decimal Juros,
    decimal Multa,
    decimal Desconto,
    decimal? Taxa,
    decimal ValorMovimentado,
    Guid ContaBancariaId,
    string Conta,
    Guid? MeioDePagamentoId,
    string? MeioDePagamento,
    string? Observacao,
    DateOnly? EstornadaEm,
    string? MotivoDoEstorno,
    decimal Troco = 0m);

/// <summary>Estorna uma baixa: o título volta a dever o valor dela e a conta ganha o lançamento contrário. O motivo é obrigatório; sem data, vale hoje.</summary>
public sealed record EstornoRequest(string Motivo, DateOnly? Data);

public enum FalhaDeTitulo
{
    NaoEncontrado,

    /// <summary>Dado que não vale (referência inexistente, valor acima do saldo...): <c>Campo</c> e <c>Mensagem</c> dizem qual.</summary>
    Invalido,

    /// <summary>A regra de negócio recusa (título quitado, cancelamento com baixa...).</summary>
    NaoPermitido,

    /// <summary>Outra pessoa mexeu no mesmo título no meio: nada foi gravado.</summary>
    Conflito,
}

public sealed record ResultadoDeTitulo<T>(T? Valor, FalhaDeTitulo? Falha, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeTitulo
{
    public static ResultadoDeTitulo<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeTitulo<T> NaoEncontrado<T>() => new(default, FalhaDeTitulo.NaoEncontrado);

    public static ResultadoDeTitulo<T> Invalido<T>(string campo, string mensagem) => new(default, FalhaDeTitulo.Invalido, campo, mensagem);

    public static ResultadoDeTitulo<T> NaoPermitido<T>(string mensagem) => new(default, FalhaDeTitulo.NaoPermitido, null, mensagem);

    public static ResultadoDeTitulo<T> Conflito<T>() => new(default, FalhaDeTitulo.Conflito);
}

/// <summary>
/// O que todo título oferece: listar, ver, lançar (com parcelamento), baixar, estornar a baixa e cancelar. A conta a receber e a pagar só dizem
/// quais são os dados de lançamento e de saída.
/// </summary>
public interface ITituloService<TDto, TRequest>
{
    /// <summary>
    /// Filtros: <c>status</c>, <c>situacao</c> (<c>atrasado</c> ou <c>a-vencer</c>), <c>de</c>/<c>ate</c> (vencimento, <c>aaaa-mm-dd</c>) e
    /// os da pessoa. Ordem padrão: vencimento.
    /// </summary>
    Task<PaginaDeResultado<TDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Os totais do que a lista mostra: aberto, vencido, a vencer e quitado. Aceita os mesmos filtros e a busca da lista.</summary>
    Task<TotaisDeTitulosDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeTitulo<TDto>> ObterAsync(Guid id, CancellationToken ct);

    /// <summary>Lança o título (ou os títulos, se parcelado) e devolve todos, na ordem das parcelas.</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<TDto>>> CriarAsync(TRequest dados, CancellationToken ct);

    Task<ResultadoDeTitulo<IReadOnlyList<BaixaDto>>> BaixasAsync(Guid id, CancellationToken ct);

    /// <summary>Registra a baixa, lança no extrato da conta e devolve o título atualizado.</summary>
    Task<ResultadoDeTitulo<TDto>> BaixarAsync(Guid id, BaixaRequest dados, CancellationToken ct);

    Task<ResultadoDeTitulo<TDto>> CancelarAsync(Guid id, CancellationToken ct);

    /// <summary>Estorna uma baixa do título: devolve o valor ao saldo e lança o contrário no extrato. Baixa já estornada não se estorna de novo.</summary>
    Task<ResultadoDeTitulo<TDto>> EstornarBaixaAsync(Guid id, Guid baixaId, EstornoRequest dados, CancellationToken ct);
}

public interface IContaReceberService : ITituloService<ContaReceberDto, ContaReceberRequest>
{
    /// <summary>Lança os títulos já ligados a quem os gerou (<c>origemTipo</c> e <c>origemId</c>: uma venda, uma encomenda, uma ficha...).</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> CriarDeOrigemAsync(ContaReceberRequest dados, string origemTipo, Guid origemId, CancellationToken ct);

    /// <summary>
    /// Abate até <c>valor</c> do que a origem ainda tem a receber, do vencimento mais distante para o mais próximo, e devolve quanto abateu
    /// (zero se não havia nada em aberto). Participa da transação de quem chama.
    /// </summary>
    Task<ResultadoDeTitulo<decimal>> AbaterDaOrigemAsync(string origemTipo, Guid origemId, decimal valor, CancellationToken ct);

    /// <summary>
    /// Recebe o título na hora, como parte do documento de origem (dinheiro e PIX da venda). A baixa nasce <b>automática</b>: cancelar o
    /// documento a estorna sozinho.
    /// </summary>
    Task<ResultadoDeTitulo<ContaReceberDto>> BaixarDaOrigemAsync(Guid id, BaixaRequest dados, CancellationToken ct);

    /// <summary>
    /// Cancela todos os títulos de uma origem. As baixas automáticas são estornadas antes (com o motivo e a data dados); se algum título
    /// tem outra baixa (lançada depois, à mão ou pela conciliação), não cancela nenhum: devolve não permitido, e essas baixas precisam
    /// ser estornadas antes. Título já cancelado é ignorado; devolve quantos foram cancelados.
    /// </summary>
    Task<ResultadoDeTitulo<int>> CancelarDeOrigemAsync(string origemTipo, Guid origemId, DateOnly data, string motivo, CancellationToken ct);

    /// <summary>
    /// Passa os títulos de uma origem para outra (a encomenda que vira venda), mantendo baixas e conciliação. Com <c>soOsTitulos</c>,
    /// só esses; sem, todos os que não estão cancelados. Devolve quantos foram passados.
    /// </summary>
    Task<ResultadoDeTitulo<int>> TransferirOrigemAsync(string deTipo, Guid deId, string paraTipo, Guid paraId, IReadOnlyCollection<Guid>? soOsTitulos, CancellationToken ct);

    /// <summary>Todos os títulos que um documento gerou, mais os que vieram deles por substituição, em ordem de número (rastreio).</summary>
    Task<IReadOnlyList<ContaReceberDto>> RastrearDaOrigemAsync(string origemTipo, Guid origemId, CancellationToken ct);

    /// <summary>Troca os títulos por outros (ver <see cref="SubstituicaoRequest"/>) e devolve a substituição com os dois lados.</summary>
    Task<ResultadoDeTitulo<SubstituicaoDto>> SubstituirAsync(SubstituicaoRequest dados, CancellationToken ct);
}

public interface IContaPagarService : ITituloService<ContaPagarDto, ContaPagarRequest>
{
    /// <summary>Lança os títulos já ligados a quem os gerou (<c>origemTipo</c> e <c>origemId</c>: uma conta recorrente, uma compra...).</summary>
    Task<ResultadoDeTitulo<IReadOnlyList<ContaPagarDto>>> CriarDeOrigemAsync(ContaPagarRequest dados, string origemTipo, Guid origemId, CancellationToken ct);

    /// <summary>
    /// Cancela todos os títulos de uma origem (a compra que os gerou). Se algum já tem baixa, não cancela nenhum: devolve não permitido,
    /// e as baixas precisam ser estornadas antes. Título já cancelado é ignorado; devolve quantos foram cancelados.
    /// </summary>
    Task<ResultadoDeTitulo<int>> CancelarDeOrigemAsync(string origemTipo, Guid origemId, CancellationToken ct);
}
