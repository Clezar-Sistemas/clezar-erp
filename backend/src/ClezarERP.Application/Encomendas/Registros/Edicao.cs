namespace ClezarERP.Application.Encomendas.Registros;

/// <summary>
/// A encomenda como deve ficar. O sinal já recebido não muda: se o total sobe, a diferença vira conta a receber vencendo em
/// <c>VencimentoDaDiferenca</c> (sem ele, na previsão); se desce, abate o que ainda há a receber.
/// </summary>
public sealed record EdicaoDeEncomendaRequest(Guid ClienteId, DateOnly DataDoPedido, DateOnly PrevisaoDeEntrega, IReadOnlyList<ItemDeEncomendaRequest> Itens, DateOnly? VencimentoDaDiferenca, string? Observacao, uint Versao, TimeOnly? HoraDeEntrega = null);

public interface IEdicaoDeEncomendaService
{
    /// <summary>Sem entrega, muda tudo (sem ficar abaixo do que já foi fabricado). Com entrega, só a previsão e a observação.</summary>
    Task<ResultadoDeEncomenda<EncomendaDto>> EditarAsync(Guid id, EdicaoDeEncomendaRequest dados, CancellationToken ct);
}
