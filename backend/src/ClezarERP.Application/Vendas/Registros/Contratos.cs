using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Vendas;

namespace ClezarERP.Application.Vendas.Registros;

/// <summary>
/// Uma linha da venda. Sem <c>PrecoUnitario</c>, vale o preço do produto (varejo ou atacado, conforme o tipo da venda). <c>Desconto</c> é do
/// item inteiro, em reais.
/// </summary>
public sealed record ItemDeVendaRequest(Guid SkuId, int Quantidade, decimal? PrecoUnitario, decimal Desconto);

/// <summary>
/// Como o cliente pagou uma parte da venda. Dinheiro e PIX (meios que não aguardam conciliação) são recebidos na hora, na conta do meio;
/// cartão e boleto ficam a receber. <c>Parcelas</c> é em quantas vezes o cliente combinou pagar (só meios que aceitam parcelas).
/// </summary>
public sealed record PagamentoDaVendaRequest(Guid MeioDePagamentoId, decimal Valor, int Parcelas, BandeiraDeCartao? Bandeira, DateOnly? PrimeiroVencimento, decimal? Troco = null);

/// <summary>
/// Registra uma venda de balcão ou de WhatsApp. Os pagamentos têm que somar exatamente o total (sem crediário). Sem cliente, é consumidor final.
/// </summary>
public sealed record VendaRequest(
    Guid? ClienteId,
    DateOnly Data,
    OrigemDaVenda Origem,
    TipoDePreco TipoDePreco,
    IReadOnlyList<ItemDeVendaRequest> Itens,
    decimal Desconto,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    string? Observacao);

/// <summary>Cancela a venda: devolve cada peça ao lugar de origem e cancela o que foi a receber (estornando o recebido na hora). O motivo é obrigatório; sem data, vale hoje.</summary>
public sealed record CancelamentoDeVendaRequest(string Motivo, DateOnly? Data);

/// <summary>A encomenda ou a ficha de onde vieram peças da venda (<c>Tipo</c> diz qual).</summary>
public sealed record DocumentoDaVendaDto(OrigemDoItem Tipo, Guid Id, string Referencia);

public sealed record VendaResumoDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly Data,
    Guid? ClienteId,
    Guid? RevendedorId,
    string Pessoa,
    OrigemDaVenda Origem,
    int Pecas,
    decimal Total,
    StatusDaVenda Status,
    IReadOnlyList<DocumentoDaVendaDto> Documentos);

public sealed record ItemDeVendaDto(
    Guid Id,
    int Ordem,
    Guid? SkuId,
    Guid? ProdutoId,
    string Referencia,
    string Produto,
    string Tamanho,
    int Quantidade,
    decimal PrecoUnitario,
    decimal Desconto,
    decimal Total,
    OrigemDoItem Origem,
    int Devolvida,
    decimal ValorNaVenda,
    string? ImagemUrl);

/// <summary>Uma parcela a receber (ou já recebida) que a venda gerou, com a taxa e o líquido previsto.</summary>
public sealed record PagamentoDaVendaDto(
    Guid TituloId,
    string Referencia,
    string? Meio,
    int Parcela,
    int TotalDeParcelas,
    DateOnly Vencimento,
    decimal Valor,
    decimal? TaxaPercentual,
    decimal ValorLiquido,
    StatusDoTitulo Status,
    string Pagador);

/// <summary>
/// O resumo do dinheiro: o que o cliente pagou (bruto), o que as operadoras retêm, o que deve cair (líquido) e quando termina de cair.
/// <c>AcrescimoDaTaxa</c> é a parte da taxa que foi repassada ao cliente (ele pagou a mais por isso); a empresa arca com <c>Taxa − AcrescimoDaTaxa</c>.
/// </summary>
public sealed record ResumoDoRecebimentoDto(decimal Bruto, decimal Taxa, decimal Liquido, DateOnly? PrevisaoDeRecebimento, decimal AcrescimoDaTaxa);

public sealed record VendaDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly Data,
    Guid? ClienteId,
    Guid? RevendedorId,
    string Pessoa,
    OrigemDaVenda Origem,
    TipoDePreco TipoDePreco,
    decimal Subtotal,
    decimal Desconto,
    decimal Total,
    string? Observacao,
    StatusDaVenda Status,
    DateOnly? CanceladaEm,
    string? MotivoDoCancelamento,
    IReadOnlyList<ItemDeVendaDto> Itens,
    IReadOnlyList<PagamentoDaVendaDto> Pagamentos,
    ResumoDoRecebimentoDto Recebimento,
    decimal SaldoAReceber,
    IReadOnlyList<DevolucaoDto> Devolucoes,
    uint Versao,
    decimal Troco);

/// <summary>Uma devolução da venda: o que voltou, o que saiu do a receber, o que se devolveu em dinheiro e a venda de troca.</summary>
public sealed record DevolucaoDto(
    Guid Id,
    string Referencia,
    DateOnly Data,
    string Motivo,
    int Pecas,
    decimal ValorDasPecas,
    decimal ValorAbatido,
    decimal ValorEstornado,
    Guid? VendaDeTrocaId,
    string? VendaDeTrocaReferencia);

public sealed record ItemDevolvidoRequest(Guid ItemDeVendaId, int Quantidade);

/// <summary>
/// Devolução de peças de uma venda. Com <c>Troca</c>, o valor devolvido paga o que se leva e os <c>Pagamentos</c> fecham a diferença; o que
/// sobrar do valor devolvido abate o a receber e o resto sai de <c>ContaBancariaId</c>. <c>VoltarParaEncomenda</c> faz a peça de encomenda
/// voltar a constar como pronta e não entregue, em vez de entrar no estoque.
/// </summary>
public sealed record DevolucaoRequest(
    DateOnly? Data,
    string Motivo,
    IReadOnlyList<ItemDevolvidoRequest> Itens,
    bool VoltarParaEncomenda,
    IReadOnlyList<ItemDeVendaRequest> Troca,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    Guid? ContaBancariaId);

public interface IDevolucaoDeVendaService
{
    /// <summary>Registra a devolução (peças, dinheiro e troca) numa transação só e devolve a venda atualizada.</summary>
    Task<ResultadoDeVenda<VendaDto>> RegistrarAsync(Guid vendaId, DevolucaoRequest dados, CancellationToken ct);
}

/// <summary>Os totais do que a lista mostra: o vendido (geradas) e o cancelado, com a quantidade de vendas e de peças.</summary>
public sealed record TotaisDeVendasDto(decimal Vendido, int Vendas, int Pecas, decimal Cancelado, int Canceladas);

/// <summary><c>Reservado</c> são as peças separadas em encomendas: o livre é <c>Saldo − Reservado</c>.</summary>
/// <summary>Um tamanho na busca da venda. Os preços são os que valem para ele (o do produto, ou o próprio com o preço por tamanho ligado).</summary>
public sealed record TamanhoParaVendaDto(Guid SkuId, string Tamanho, int Saldo, int Reservado, decimal PrecoVarejo, decimal PrecoAtacado);

/// <summary>O produto como o PDV precisa: preços, foto e o saldo de cada tamanho.</summary>
public sealed record ProdutoParaVendaDto(Guid ProdutoId, string Referencia, string Nome, string? ImagemUrl, decimal PrecoVarejo, decimal PrecoAtacado, IReadOnlyList<TamanhoParaVendaDto> Tamanhos, Guid? ColecaoId = null);

/// <summary>Uma linha de uma venda que nasce de outro documento (acerto de ficha, entrega de encomenda). Sem <c>PrecoUnitario</c>, vale o do produto.</summary>
public sealed record ItemDeVendaDeDocumento(Guid? SkuId, int Quantidade, decimal? PrecoUnitario, decimal Desconto, OrigemDoItem Origem, Guid? OrigemItemId, string? Descricao = null, string? Tamanho = null);

/// <summary>
/// A venda que um documento gera: cliente ou revendedor, itens com a origem de cada peça (só os de estoque dão saída de estoque) e
/// pagamentos que podem cobrir só parte do total: o resto vira uma conta a receber da pessoa, vencendo em <c>VencimentoDoRestante</c>.
/// <c>ValorJaCoberto</c> é o que já foi cobrado antes por outra via (o sinal da encomenda, cujos recebíveis passam para esta venda): não se cobra de novo.
/// </summary>
public sealed record VendaDeDocumento(
    Guid? ClienteId,
    Guid? RevendedorId,
    DateOnly Data,
    OrigemDaVenda Origem,
    TipoDePreco TipoDePreco,
    IReadOnlyList<ItemDeVendaDeDocumento> Itens,
    decimal Desconto,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    DateOnly? VencimentoDoRestante,
    string? Observacao,
    decimal ValorJaCoberto = 0m);

/// <summary>
/// Gera a venda de um documento (o acerto de uma ficha, a entrega de uma encomenda), dentro da transação do chamador, que a confirma
/// ou desfaz junto com o documento.
/// </summary>
public interface IRegistradorDeVendaDeDocumento
{
    Task<ResultadoDeVenda<VendaDto>> RegistrarAsync(VendaDeDocumento dados, CancellationToken ct);
}

/// <summary>
/// O que cada origem de peça (ficha, encomenda) faz quando a venda que a usou é cancelada: devolve a peça ao lugar dela. Roda dentro da
/// transação do cancelamento. Cada origem tem a sua implementação, e a venda só conhece este contrato.
/// </summary>
public interface IOrigemDosItensDeVenda
{
    OrigemDoItem Origem { get; }

    /// <summary>Desfaz o uso das peças: <c>itens</c> são o item de origem e a quantidade que a venda levou.</summary>
    Task<ResultadoDeVenda<bool>> DesfazerAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, int Quantidade)> itens, CancellationToken ct);

    /// <summary>Peças que o cliente devolveu e vão para o estoque: acerta a origem e dá a entrada.</summary>
    Task<ResultadoDeVenda<bool>> DevolverAoEstoqueAsync(Guid vendaId, IReadOnlyList<(Guid ItemDeOrigemId, Guid? SkuId, int Quantidade)> itens, CancellationToken ct);
}

public enum FalhaDeVenda
{
    NaoEncontrado,

    /// <summary>Dado que não vale (item sem quantidade, pagamento que não fecha...): <c>Campo</c> e <c>Mensagem</c> dizem qual.</summary>
    Invalido,

    /// <summary>A regra de negócio recusa (venda sem saldo, venda já cancelada, parcela recebida depois...).</summary>
    NaoPermitido,

    /// <summary>Outra pessoa mexeu no mesmo saldo ou na mesma venda no meio: nada foi gravado.</summary>
    Conflito,
}

public sealed record ResultadoDeVenda<T>(T? Valor, FalhaDeVenda? Falha, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeVenda
{
    public static ResultadoDeVenda<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeVenda<T> NaoEncontrado<T>() => new(default, FalhaDeVenda.NaoEncontrado);

    public static ResultadoDeVenda<T> Invalido<T>(string campo, string mensagem) => new(default, FalhaDeVenda.Invalido, campo, mensagem);

    public static ResultadoDeVenda<T> NaoPermitido<T>(string mensagem) => new(default, FalhaDeVenda.NaoPermitido, null, mensagem);

    public static ResultadoDeVenda<T> Conflito<T>() => new(default, FalhaDeVenda.Conflito);
}

public interface IVendaService
{
    /// <summary>
    /// Busca por cliente ou pelo número da venda (<c>VEN-000001</c> ou só <c>1</c>, se existir). Filtros: <c>status</c>, <c>origem</c>,
    /// <c>clienteId</c> e <c>data</c> (<c>aaaa-mm-dd..aaaa-mm-dd</c>). Ordem padrão: número, do último registrado.
    /// </summary>
    Task<PaginaDeResultado<VendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Os totais do que a lista mostra, com a mesma busca e os mesmos filtros dela.</summary>
    Task<TotaisDeVendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeVenda<VendaDto>> ObterAsync(Guid id, CancellationToken ct);

    /// <summary>O rastreio dos títulos da venda: os dela e os que os substituíram, em ordem de número.</summary>
    Task<ResultadoDeVenda<IReadOnlyList<ContaReceberDto>>> TitulosAsync(Guid id, CancellationToken ct);

    /// <summary>Registra a venda: itens, saída de estoque, contas a receber e o recebimento na hora, na mesma transação.</summary>
    Task<ResultadoDeVenda<VendaDto>> RegistrarAsync(VendaRequest dados, CancellationToken ct);

    Task<ResultadoDeVenda<VendaDto>> CancelarAsync(Guid id, CancelamentoDeVendaRequest dados, CancellationToken ct);

    /// <summary>Produtos ativos com preços e saldo por tamanho, para o PDV buscar por referência ou nome (no máximo 30).</summary>
    Task<IReadOnlyList<ProdutoParaVendaDto>> ProdutosParaVendaAsync(string? busca, Guid? colecaoId, CancellationToken ct);
}
