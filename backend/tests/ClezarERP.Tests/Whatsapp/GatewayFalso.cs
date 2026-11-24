using ClezarERP.Application.Whatsapp.Gateway;

namespace ClezarERP.Tests.Whatsapp;

/// <summary>O worker de mentira: guarda o que a API pediu e, com <see cref="Erro"/>, finge estar fora do ar.</summary>
public sealed class GatewayFalso : IGatewayDoWhatsapp
{
    public List<Guid> Iniciadas { get; } = [];

    public List<(Guid EmpresaId, Guid NumeroId, Guid MensagemId, string Destino, string Texto, IReadOnlyList<string> Fotos)> Enviadas { get; } = [];

    public string? Erro { get; set; }

    public Task<ResultadoDoGateway> IniciarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct)
    {
        if (Erro is not null)
        {
            return Task.FromResult(ResultadoDoGateway.Falha(Erro));
        }

        Iniciadas.Add(numeroId);
        return Task.FromResult(ResultadoDoGateway.Sucesso);
    }

    public Task<ResultadoDoGateway> EncerrarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        Task.FromResult(Erro is null ? ResultadoDoGateway.Sucesso : ResultadoDoGateway.Falha(Erro));

    public Task<ResultadoDoGateway> EnviarAsync(Guid empresaId, Guid numeroId, Guid mensagemId, string destino, string texto, IReadOnlyList<string> fotos, CancellationToken ct)
    {
        if (Erro is not null)
        {
            return Task.FromResult(ResultadoDoGateway.Falha(Erro));
        }

        lock (Enviadas)
        {
            Enviadas.Add((empresaId, numeroId, mensagemId, destino, texto, fotos));
        }

        return Task.FromResult(ResultadoDoGateway.Sucesso);
    }
}
