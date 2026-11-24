namespace ClezarERP.Application.Whatsapp.Numeros;

/// <summary>Um número da empresa. <c>Status</c> é <c>Desconectado</c>, <c>AguardandoQr</c> ou <c>Conectado</c>.</summary>
public sealed record NumeroDeWhatsappDto(Guid Id, string Apelido, string? Telefone, string Status, int LimiteDiario);

public sealed record NumeroDeWhatsappRequest(string Apelido, int LimiteDiario);

public sealed record ResultadoDeNumero(NumeroDeWhatsappDto? Valor, string? Campo = null, string? Mensagem = null, bool NaoEncontrado = false, bool Conflito = false)
{
    public bool Sucesso => Valor is not null;
}

public interface INumerosDeWhatsappService
{
    Task<IReadOnlyList<NumeroDeWhatsappDto>> ListarAsync(CancellationToken ct);

    Task<ResultadoDeNumero> CriarAsync(NumeroDeWhatsappRequest dados, CancellationToken ct);

    /// <summary>Abre a sessão do número; o QR code chega depois, pelos eventos.</summary>
    Task<ResultadoDeNumero> ConectarAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeNumero> DesconectarAsync(Guid id, CancellationToken ct);

    /// <summary>Remove um número desconectado e sem mensagens na fila ou no histórico.</summary>
    Task<ResultadoDeNumero> RemoverAsync(Guid id, CancellationToken ct);
}
