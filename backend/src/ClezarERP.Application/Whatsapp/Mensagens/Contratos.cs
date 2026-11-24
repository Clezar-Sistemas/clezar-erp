namespace ClezarERP.Application.Whatsapp.Mensagens;

/// <summary>
/// Uma mensagem para a fila: texto e/ou fotos (pelo menos um dos dois). O destino é o telefone com DDD (o 55 é opcional). As fotos são os
/// endereços que a própria API entregou ao mostrar o produto; fotos de outra empresa ou de outro lugar são recusadas.
/// </summary>
public sealed record MensagemDeWhatsappRequest(Guid NumeroId, string Destino, string Texto, IReadOnlyList<string>? Fotos = null);

public sealed record MensagemDeWhatsappDto(
    Guid Id,
    Guid NumeroId,
    string Destino,
    string Texto,
    int QuantidadeDeFotos,
    string Status,
    int Tentativas,
    DateTime EnviarApos,
    DateTime? EnviadaEm,
    string? Erro);

public sealed record ResultadoDeMensagem(MensagemDeWhatsappDto? Valor, string? Campo = null, string? Mensagem = null, bool NaoEncontrado = false)
{
    public bool Sucesso => Valor is not null;
}

public interface IFilaDeWhatsappService
{
    Task<ResultadoDeMensagem> EnfileirarAsync(MensagemDeWhatsappRequest dados, CancellationToken ct);

    /// <summary>As mensagens mais recentes da empresa, opcionalmente de um número só.</summary>
    Task<IReadOnlyList<MensagemDeWhatsappDto>> ListarAsync(Guid? numeroId, CancellationToken ct);
}
