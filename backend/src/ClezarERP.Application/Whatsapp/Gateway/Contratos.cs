namespace ClezarERP.Application.Whatsapp.Gateway;

/// <summary>Resultado de falar com o worker: a falha esperada volta como valor, não como exceção.</summary>
public sealed record ResultadoDoGateway(bool Ok, string? Erro = null, bool LimiteAtingido = false)
{
    public static ResultadoDoGateway Sucesso { get; } = new(true);

    public static ResultadoDoGateway Falha(string erro) => new(false, erro);

    /// <summary>O worker recusou pelo limite diário do sistema (429): insistir agora não adianta.</summary>
    public static ResultadoDoGateway LimiteDiario(string erro) => new(false, erro, LimiteAtingido: true);
}

/// <summary>O worker que roda o whatsapp-web.js (ADR 0018). Trocável por um fake nos testes.</summary>
public interface IGatewayDoWhatsapp
{
    /// <summary>Abre a sessão do número. O QR code e o status voltam depois como eventos.</summary>
    Task<ResultadoDoGateway> IniciarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct);

    Task<ResultadoDoGateway> EncerrarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct);

    /// <summary>
    /// Entrega a mensagem à fila do número no worker, que espera de 1 a 5 s, mostra "digitando" e envia. Falha aqui é o worker fora do ar;
    /// o resultado do envio em si volta depois como evento (<c>enviada</c> ou <c>falhou</c>).
    /// </summary>
    Task<ResultadoDoGateway> EnviarAsync(Guid empresaId, Guid numeroId, Guid mensagemId, string destino, string texto, IReadOnlyList<string> fotos, CancellationToken ct);
}

/// <summary>Algo que aconteceu num número. <c>Tipo</c>: <c>qr</c> (Dados é o QR), <c>status</c> (Dados é o novo status) ou <c>mensagem</c>.</summary>
public sealed record EventoDeWhatsapp(string Tipo, Guid NumeroId, string? Dados);

public interface IPublicadorDeEventosDeWhatsapp
{
    void Publicar(Guid empresaId, EventoDeWhatsapp evento);
}

public interface IOuvinteDeEventosDeWhatsapp
{
    /// <summary>Os eventos da empresa a partir de agora, até o cliente se desconectar.</summary>
    IAsyncEnumerable<EventoDeWhatsapp> OuvirAsync(Guid empresaId, CancellationToken ct);
}
