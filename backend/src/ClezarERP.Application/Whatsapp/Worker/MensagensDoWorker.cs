namespace ClezarERP.Application.Whatsapp.Worker;

/// <summary>
/// Uma mensagem que passou pelo número. <c>Telefone</c> é o do contato (só dígitos com DDI), <c>DeMim</c> diz que saiu deste número e
/// <c>Tipo</c> é <c>texto</c>, <c>foto</c> ou <c>outro</c>.
/// </summary>
public sealed record MensagemDoWorkerRequest(
    Guid EmpresaId,
    Guid NumeroId,
    string IdNoWhatsapp,
    string Telefone,
    string? Nome,
    bool DeMim,
    string Tipo,
    string? Texto,
    string? FotoBase64,
    DateTimeOffset Em);

public interface IRecebimentoDeMensagensService
{
    Task<ResultadoDoEvento> ReceberAsync(MensagemDoWorkerRequest mensagem, CancellationToken ct);
}
