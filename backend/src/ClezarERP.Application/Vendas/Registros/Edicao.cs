namespace ClezarERP.Application.Vendas.Registros;

/// <summary>O que se corrige numa venda sem mexer em peça nem em dinheiro. Sem <c>ClienteId</c>, é consumidor final.</summary>
public sealed record EdicaoDeVendaRequest(Guid? ClienteId, DateOnly Data, string? Observacao, uint Versao);

public interface IEdicaoDeVendaService
{
    /// <summary>
    /// Só a venda gerada. O cliente muda apenas nas vendas de balcão e WhatsApp (as de ficha e encomenda são de quem está no documento).
    /// A data muda a venda nos relatórios; o que entrou no caixa continua no dia em que entrou.
    /// </summary>
    Task<ResultadoDeVenda<VendaDto>> EditarAsync(Guid id, EdicaoDeVendaRequest dados, CancellationToken ct);
}
