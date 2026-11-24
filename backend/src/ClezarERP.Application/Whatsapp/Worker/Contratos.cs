namespace ClezarERP.Application.Whatsapp.Worker;

/// <summary>
/// O que o worker conta à API. <c>Tipo</c>: <c>qr</c> (Dados é o QR), <c>pronto</c> (Dados é o telefone da conta), <c>desconectado</c>,
/// <c>enviada</c>, <c>falhou</c> (nada saiu: pode tentar de novo) ou <c>parcial</c> (o texto saiu e uma foto falhou: não repetir); as três
/// últimas trazem <c>MensagemId</c> e, nas de falha, o motivo em Dados.
/// </summary>
public sealed record EventoDoWorkerRequest(Guid EmpresaId, Guid NumeroId, string Tipo, Guid? MensagemId, string? Dados);

public sealed record ResultadoDoEvento(bool Ok, bool NaoEncontrado = false, string? Erro = null);

public interface IEventosDoWorkerService
{
    Task<ResultadoDoEvento> ReceberAsync(EventoDoWorkerRequest evento, CancellationToken ct);
}

/// <summary>Tira mensagens da fila do banco e entrega ao worker, respeitando o limite diário do número.</summary>
public interface IDespachanteDeWhatsapp
{
    /// <summary>Despacha o que cabe do número da empresa atual. Sem efeito se o número não está conectado.</summary>
    Task DespacharAsync(Guid numeroId, CancellationToken ct);

    /// <summary>
    /// Para a empresa atual: devolve à fila o que ficou preso em "enviando" (worker reiniciado) e despacha os números
    /// conectados que têm mensagens esperando.
    /// </summary>
    Task VarrerAsync(CancellationToken ct);
}
