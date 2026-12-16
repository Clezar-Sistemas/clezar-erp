using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Fichas;

namespace ClezarERP.Application.Fichas.Registros;

public sealed record ItemDeFichaRequest(Guid SkuId, int Quantidade);

/// <summary>
/// Envia a ficha: tira as peças do estoque (o preço é o de atacado do dia, copiado). <c>ComissaoPercentual</c> (de 0 a 100) é o que o
/// revendedor leva do que vender.
/// </summary>
public sealed record FichaRequest(Guid RevendedorId, DateOnly DataDeEnvio, DateOnly? PrazoDeAcerto, decimal ComissaoPercentual, IReadOnlyList<ItemDeFichaRequest> Itens, string? Observacao);

/// <summary>O que aconteceu com um item da ficha neste acerto. O que sobra (saldo menos vendida e devolvida) continua com o revendedor.</summary>
public sealed record ItemDoAcertoRequest(Guid ItemDeFichaId, int Vendida, int Devolvida);

/// <summary>
/// Como será a nova ficha que o acerto abre: o que continua com o revendedor passa para ela (sem mexer no estoque) e os <c>Itens</c>
/// novos saem do estoque. Sem prazo (ou sem o pedido inteiro), vale o da ficha acertada se ainda não passou; sem comissão, a dela.
/// </summary>
public sealed record NovaFichaDoAcertoRequest(DateOnly? PrazoDeAcerto, decimal? ComissaoPercentual, IReadOnlyList<ItemDeFichaRequest> Itens);

/// <summary>
/// Acerta a ficha. O vendido gera uma venda de atacado para o revendedor (com a comissão como desconto); os <c>Pagamentos</c> podem cobrir
/// só parte dela, e o resto vira conta a receber dele, vencendo em <c>VencimentoDoRestante</c>. O devolvido volta ao estoque. A ficha
/// acertada é sempre encerrada: havendo saldo ou item novo, abre-se outra (<c>NovaFicha</c> só ajusta como ela é).
/// </summary>
public sealed record AcertoDeFichaRequest(
    DateOnly Data,
    IReadOnlyList<ItemDoAcertoRequest> Itens,
    IReadOnlyList<PagamentoDaVendaRequest> Pagamentos,
    DateOnly? VencimentoDoRestante,
    NovaFichaDoAcertoRequest? NovaFicha,
    string? Observacao);

public sealed record CancelamentoDeFichaRequest(string Motivo, DateOnly? Data);

public sealed record FichaResumoDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly DataDeEnvio,
    DateOnly? PrazoDeAcerto,
    Guid RevendedorId,
    string Revendedor,
    StatusDaFicha Status,
    bool Atrasada,
    int Enviadas,
    int EmPoder,
    decimal ValorEmPoder);

public sealed record ItemDeFichaDto(Guid Id, int Ordem, Guid SkuId, Guid ProdutoId, string Referencia, string Produto, string Tamanho, int Enviada, int Vendida, int Devolvida, int Transferida, int Saldo, decimal PrecoUnitario, string? ImagemUrl);

/// <summary>Um acerto: o que ele vendeu, devolveu e deixou com o revendedor, a venda que gerou (e se ela foi cancelada) e a nova ficha que recebeu o saldo.</summary>
public sealed record AcertoDeFichaDto(
    Guid Id,
    DateOnly Data,
    int Vendidas,
    int Devolvidas,
    int Mantidas,
    Guid? VendaId,
    string? VendaReferencia,
    bool VendaCancelada,
    Guid? NovaFichaId,
    string? NovaFichaReferencia,
    string? Observacao);

public sealed record FichaDto(
    Guid Id,
    long Numero,
    string Referencia,
    DateOnly DataDeEnvio,
    DateOnly? PrazoDeAcerto,
    decimal ComissaoPercentual,
    Guid RevendedorId,
    string Revendedor,
    StatusDaFicha Status,
    bool Atrasada,
    string? Observacao,
    DateOnly? CanceladaEm,
    string? MotivoDoCancelamento,
    int EmPoder,
    decimal ValorEmPoder,
    IReadOnlyList<ItemDeFichaDto> Itens,
    IReadOnlyList<AcertoDeFichaDto> Acertos,
    uint Versao);

/// <summary>O que o acerto gerou, para a tela abrir a venda e a nova ficha.</summary>
public sealed record ResultadoDoAcertoDto(FichaDto Ficha, Guid? VendaId, Guid? NovaFichaId);

/// <summary>Os totais do que a lista mostra: fichas abertas ou parciais, as atrasadas e o que está com os revendedores.</summary>
public sealed record TotaisDeFichasDto(int EmAberto, int Atrasadas, int PecasEmPoder, decimal ValorEmPoder);

public sealed record LinhaDeRevendedorDto(Guid RevendedorId, string Revendedor, int Fichas, int Atrasadas, int PecasEmPoder, decimal ValorEmPoder, DateOnly? FichaMaisAntiga);

public enum FalhaDeFicha
{
    NaoEncontrado,
    Invalido,
    NaoPermitido,
    Conflito,
}

public sealed record ResultadoDeFicha<T>(T? Valor, FalhaDeFicha? Falha, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeFicha
{
    public static ResultadoDeFicha<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeFicha<T> NaoEncontrado<T>() => new(default, FalhaDeFicha.NaoEncontrado);

    public static ResultadoDeFicha<T> Invalido<T>(string campo, string mensagem) => new(default, FalhaDeFicha.Invalido, campo, mensagem);

    public static ResultadoDeFicha<T> NaoPermitido<T>(string mensagem) => new(default, FalhaDeFicha.NaoPermitido, null, mensagem);

    public static ResultadoDeFicha<T> Conflito<T>() => new(default, FalhaDeFicha.Conflito);
}

/// <summary>Só leitura: a lista, os totais e as fichas em aberto por revendedor.</summary>
public interface IConsultasDeFichasService
{
    /// <summary>
    /// Busca por revendedor e pelo número (<c>FIC-000001</c> ou só <c>1</c>, se existir). Filtros: <c>status</c>, <c>revendedorId</c>, <c>situacao=atrasada</c>
    /// e os períodos <c>envio</c> e <c>prazo</c> (<c>aaaa-mm-dd..aaaa-mm-dd</c>). Ordem padrão: envio, da mais nova.
    /// </summary>
    Task<PaginaDeResultado<FichaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<TotaisDeFichasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>As fichas em aberto por revendedor: quanto está com cada um e há quanto tempo.</summary>
    Task<IReadOnlyList<LinhaDeRevendedorDto>> EmAbertoPorRevendedorAsync(CancellationToken ct);
}

public interface IFichaService
{
    Task<ResultadoDeFicha<FichaDto>> ObterAsync(Guid id, CancellationToken ct);

    /// <summary>
    /// Envia a ficha: número FIC e saída do estoque, na mesma transação (a política de venda sem estoque vale aqui também). Recusa se o
    /// revendedor já tem ficha em aberto.
    /// </summary>
    Task<ResultadoDeFicha<FichaDto>> RegistrarAsync(FichaRequest dados, CancellationToken ct);

    /// <summary>Acerta e encerra a ficha: venda do vendido, devolução ao estoque e nova ficha com o saldo e o levado a mais. Tudo ou nada.</summary>
    Task<ResultadoDeFicha<ResultadoDoAcertoDto>> AcertarAsync(Guid id, AcertoDeFichaRequest dados, CancellationToken ct);

    /// <summary>Cancela a ficha aberta, sem acerto, e devolve as peças ao estoque.</summary>
    Task<ResultadoDeFicha<FichaDto>> CancelarAsync(Guid id, CancelamentoDeFichaRequest dados, CancellationToken ct);

}
