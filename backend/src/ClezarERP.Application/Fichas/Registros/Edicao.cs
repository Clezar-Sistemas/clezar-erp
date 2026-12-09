namespace ClezarERP.Application.Fichas.Registros;

/// <summary>A ficha como deve ficar. <c>Versao</c> é a que a tela leu: se outra pessoa mudou a ficha desde então, dá conflito.</summary>
public sealed record EdicaoDeFichaRequest(Guid RevendedorId, DateOnly DataDeEnvio, DateOnly? PrazoDeAcerto, decimal ComissaoPercentual, IReadOnlyList<ItemDeFichaRequest> Itens, string? Observacao, uint Versao);

public interface IEdicaoDeFichaService
{
    /// <summary>Só a ficha aberta, sem acerto. A diferença das peças sai do estoque ou volta para ele; o item que já estava mantém o preço.</summary>
    Task<ResultadoDeFicha<FichaDto>> EditarAsync(Guid id, EdicaoDeFichaRequest dados, CancellationToken ct);
}
