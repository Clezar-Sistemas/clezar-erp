using ClezarERP.Domain.Numeracao;

namespace ClezarERP.Application.Comum.Abstractions;

public interface INumeracao
{
    /// <summary>
    /// Reserva o próximo número da empresa atual para o tipo. Precisa rodar dentro da transação que grava o documento:
    /// se ela for desfeita, o número volta junto e a sequência não tem buracos.
    /// </summary>
    Task<long> ProximoNumeroAsync(TipoDeNumeracao tipo, CancellationToken ct);
}
