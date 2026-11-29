namespace ClezarERP.Application.Whatsapp.Conversas;

public sealed record ConversaDto(
    Guid Id,
    Guid NumeroId,
    string NumeroApelido,
    string Telefone,
    string? Nome,
    Guid? ClienteId,
    string? ClienteNome,
    Guid? RevendedorId,
    string? RevendedorNome,
    string Previa,
    DateTime UltimaMensagemEm,
    int NaoLidas,
    string? FotoDoPerfilUrl);

/// <summary>
/// Um balão da conversa. <c>Direcao</c>: <c>Recebida</c> ou <c>Enviada</c>; <c>Tipo</c>: <c>Texto</c>, <c>Foto</c> ou <c>Outro</c>;
/// <c>Status</c>: <c>Recebida</c>, <c>Enviada</c> ou, para o que ainda está na fila, <c>Pendente</c>, <c>Enviando</c> ou <c>Falhou</c>.
/// </summary>
public sealed record BalaoDaConversaDto(Guid Id, string Direcao, string Tipo, string Texto, string? FotoUrl, DateTime Em, string Status, string? Erro);

/// <summary>A resposta numa conversa: texto, uma foto (JPEG, PNG ou WebP em base64) ou os dois.</summary>
public sealed record RespostaNaConversaRequest(string Texto, string? FotoBase64 = null);

/// <summary>Nulo desfaz a escolha: o cliente volta a ser achado pelo telefone.</summary>
public sealed record ClienteDaConversaRequest(Guid? ClienteId);

/// <summary>Nulo desfaz a escolha: o revendedor volta a ser achado pelo telefone.</summary>
public sealed record RevendedorDaConversaRequest(Guid? RevendedorId);

public sealed record ResultadoDeConversa<T>(T? Valor, string? Campo = null, string? Mensagem = null, bool NaoEncontrado = false)
    where T : class
{
    public bool Sucesso => Valor is not null;
}

public interface IConversasDeWhatsappService
{
    /// <summary>As conversas mais recentes, opcionalmente filtradas por nome ou telefone.</summary>
    Task<IReadOnlyList<ConversaDto>> ListarAsync(string? busca, CancellationToken ct);

    /// <summary>Os balões mais recentes, do mais antigo para o mais novo.</summary>
    Task<ResultadoDeConversa<IReadOnlyList<BalaoDaConversaDto>>> MensagensAsync(Guid conversaId, CancellationToken ct);

    /// <summary>Põe a resposta na fila do número da conversa.</summary>
    Task<ResultadoDeConversa<BalaoDaConversaDto>> ResponderAsync(Guid conversaId, RespostaNaConversaRequest dados, CancellationToken ct);

    Task<ResultadoDeConversa<ConversaDto>> MarcarLidaAsync(Guid conversaId, CancellationToken ct);

    Task<ResultadoDeConversa<ConversaDto>> VincularClienteAsync(Guid conversaId, ClienteDaConversaRequest dados, CancellationToken ct);

    Task<ResultadoDeConversa<ConversaDto>> VincularRevendedorAsync(Guid conversaId, RevendedorDaConversaRequest dados, CancellationToken ct);
}
