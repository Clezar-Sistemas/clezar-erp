using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Encomendas;

namespace ClezarERP.Application.Encomendas.Registros;

/// <summary>
/// Uma peça pedida. Sem <c>PrecoUnitario</c>, vale o de varejo do produto, copiado. <c>DoEstoque</c>: a peça já existe, não vai para a
/// produção e fica separada até a entrega. Sem <c>SkuId</c>, é a peça sob medida: pede <c>Descricao</c> e preço. <c>Observacao</c> é o que a peça tem de diferente.
/// </summary>
public sealed record ItemDeEncomendaRequest(Guid? SkuId, int Quantidade, decimal? PrecoUnitario, bool DoEstoque = false, string? Descricao = null, string? Tamanho = null, string? Observacao = null);

/// <summary>
/// Registra a encomenda. Os <c>Pagamentos</c> são o sinal (podem ser nenhum, ou cobrir tudo); dinheiro e PIX são recebidos na hora, e o que
/// faltar vira conta a receber vencendo em <c>VencimentoDoRestante</c> (sem ele, na previsão de entrega). Nada sai do estoque no registro.
/// </summary>
public sealed record EncomendaRequest(
    Guid ClienteId,
    DateOnly DataDoPedido,
    DateOnly PrevisaoDeEntrega,
    IReadOnlyList<ItemDeEncomendaRequest> Itens,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    DateOnly? VencimentoDoRestante,
    string? Observacao,
    TimeOnly? HoraDeEntrega = null);

/// <summary>Quanto de um item foi fabricado agora. Positivo soma; negativo corrige para menos (nunca abaixo do já entregue).</summary>
public sealed record ItemDaProducaoRequest(Guid ItemDeEncomendaId, int Quantidade);

public sealed record ProducaoRequest(IReadOnlyList<ItemDaProducaoRequest> Itens);

public sealed record ItemDaEntregaRequest(Guid ItemDeEncomendaId, int Quantidade);

/// <summary>
/// Entrega: vira uma venda do cliente (<c>ClienteId</c>, quem retira) com peças de uma ou mais encomendas, dele ou de outros clientes
/// (só o que está pronto; as separadas do estoque saem dele agora), e, se quiser, outras peças do estoque. Os recebíveis das encomendas passam para a venda, e o que o cliente já pagou como sinal não se cobra de novo; os
/// <c>Pagamentos</c> cobrem o resto, e o que faltar fica a receber em <c>VencimentoDoRestante</c>.
/// </summary>
public sealed record EntregaRequest(
    Guid ClienteId,
    DateOnly Data,
    IReadOnlyList<ItemDaEntregaRequest> Itens,
    IReadOnlyList<ItemDeVendaRequest> ItensDeEstoque,
    decimal Desconto,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    DateOnly? VencimentoDoRestante,
    string? Observacao);

/// <summary>Cancela a encomenda sem entrega. O que já foi fabricado pode entrar no estoque (<c>GerarEstoque</c>) ou ser descartado.</summary>
public sealed record CancelamentoDeEncomendaRequest(string Motivo, DateOnly? Data, bool GerarEstoque);

public sealed record EncomendaResumoDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly DataDoPedido,
    DateOnly PrevisaoDeEntrega,
    Guid ClienteId,
    string Cliente,
    StatusDaEncomenda Status,
    SituacaoDoPrazo Prazo,
    int Pedidas,
    int Fabricadas,
    int Entregues,
    decimal Total,
    DateOnly? ProducaoIniciadaEm,
    TimeOnly? HoraDeEntrega = null);

/// <summary>O prazo da encomenda em andamento: atrasada (previsão vencida), próxima do prazo (dentro dos dias de alerta) ou no prazo. Sem andamento (entregue, cancelada), no prazo.</summary>
public enum SituacaoDoPrazo
{
    NoPrazo,
    Proxima,
    Atrasada,
}

public sealed record ItemDeEncomendaDto(Guid Id, int Ordem, Guid? SkuId, Guid? ProdutoId, string Referencia, string Produto, string Tamanho, int Solicitada, int Fabricada, int Entregue, int Disponivel, decimal PrecoUnitario, decimal Total, bool DoEstoque, string? Observacao, string? ImagemUrl);

/// <summary>Uma conta a receber da encomenda (sinal e restante), ou da venda para onde ela foi transferida.</summary>
public sealed record RecebivelDaEncomendaDto(Guid TituloId, string Referencia, string? Meio, int Parcela, int TotalDeParcelas, DateOnly Vencimento, decimal Valor, decimal ValorBaixado, string Status, string Origem);

/// <summary>Uma venda que entregou peças da encomenda.</summary>
public sealed record EntregaDaEncomendaDto(Guid VendaId, string VendaReferencia, DateOnly Data, int Pecas, bool Cancelada);

public sealed record EncomendaDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly DataDoPedido,
    DateOnly PrevisaoDeEntrega,
    Guid ClienteId,
    string Cliente,
    string? ClienteTelefone,
    StatusDaEncomenda Status,
    SituacaoDoPrazo Prazo,
    string? Observacao,
    DateOnly? ProducaoIniciadaEm,
    DateOnly? CanceladaEm,
    string? MotivoDoCancelamento,
    decimal Total,
    decimal Recebido,
    IReadOnlyList<ItemDeEncomendaDto> Itens,
    IReadOnlyList<RecebivelDaEncomendaDto> Recebiveis,
    IReadOnlyList<EntregaDaEncomendaDto> Entregas,
    string MensagemParaOCliente,
    uint Versao,
    TimeOnly? HoraDeEntrega = null);

public sealed record ResultadoDaEntregaDto(Guid VendaId, string VendaReferencia, IReadOnlyList<Guid> Encomendas);

/// <summary>Os totais do que a lista mostra: encomendas em andamento, atrasadas, próximas do prazo e o que falta entregar.</summary>
public sealed record TotaisDeEncomendasDto(int EmAndamento, int Atrasadas, int Proximas, int PecasAEntregar, decimal ValorAEntregar);

public enum FalhaDeEncomenda
{
    NaoEncontrado,
    Invalido,
    NaoPermitido,
    Conflito,
}

public sealed record ResultadoDeEncomenda<T>(T? Valor, FalhaDeEncomenda? Falha, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeEncomenda
{
    public static ResultadoDeEncomenda<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeEncomenda<T> NaoEncontrado<T>() => new(default, FalhaDeEncomenda.NaoEncontrado);

    public static ResultadoDeEncomenda<T> Invalido<T>(string campo, string mensagem) => new(default, FalhaDeEncomenda.Invalido, campo, mensagem);

    public static ResultadoDeEncomenda<T> NaoPermitido<T>(string mensagem) => new(default, FalhaDeEncomenda.NaoPermitido, null, mensagem);

    public static ResultadoDeEncomenda<T> Conflito<T>() => new(default, FalhaDeEncomenda.Conflito);
}

/// <summary>Só leitura: a lista, os totais e as encomendas em andamento de um cliente.</summary>
public interface IConsultasDeEncomendasService
{
    Task<IReadOnlyList<EncomendaResumoDto>> EmAndamentoDoClienteAsync(Guid clienteId, CancellationToken ct);

    /// <summary>
    /// Busca por cliente e pelo número (<c>ENC-000001</c> ou só <c>1</c>, se existir). Filtros: <c>status</c>, <c>clienteId</c>, <c>prazo=atrasada|proxima</c>
    /// (calculado no servidor, antes da paginação) e o período <c>previsao</c>. Ordem padrão: previsão de entrega, da mais próxima.
    /// </summary>
    Task<PaginaDeResultado<EncomendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<TotaisDeEncomendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct);
}

public interface IEncomendaService
{
    Task<ResultadoDeEncomenda<EncomendaDto>> ObterAsync(Guid id, CancellationToken ct);

    /// <summary>Registra a encomenda: número ENC, o sinal recebido (na hora, se dinheiro ou PIX) e o restante a receber, tudo ou nada.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> RegistrarAsync(EncomendaRequest dados, CancellationToken ct);

    /// <summary>Coloca em produção a encomenda aberta, antes de haver peça pronta.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> IniciarProducaoAsync(Guid id, CancellationToken ct);

    /// <summary>Volta para aberta a encomenda em produção sem nada fabricado nem entregue.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> DesfazerProducaoAsync(Guid id, CancellationToken ct);

    /// <summary>Registra o que foi fabricado agora, por item.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> RegistrarProducaoAsync(Guid id, ProducaoRequest dados, CancellationToken ct);

    /// <summary>Entrega: gera a venda do cliente, soma o entregue de cada item e passa os recebíveis das encomendas para a venda. Tudo ou nada.</summary>
    Task<ResultadoDeEncomenda<ResultadoDaEntregaDto>> EntregarAsync(EntregaRequest dados, CancellationToken ct);

    /// <summary>Cancela a encomenda sem entrega: cancela o a receber (estornando o recebido na hora) e, se pedido, gera o estoque do que foi fabricado.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> CancelarAsync(Guid id, CancelamentoDeEncomendaRequest dados, CancellationToken ct);
}
