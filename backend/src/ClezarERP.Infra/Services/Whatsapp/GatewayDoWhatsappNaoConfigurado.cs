using ClezarERP.Application.Whatsapp.Gateway;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>O gateway enquanto o worker não está ligado: toda chamada falha com um aviso claro.</summary>
public sealed class GatewayDoWhatsappNaoConfigurado : IGatewayDoWhatsapp
{
    private const string Aviso = "O serviço de WhatsApp não está configurado neste servidor.";

    public Task<ResultadoDoGateway> IniciarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        Task.FromResult(ResultadoDoGateway.Falha(Aviso));

    public Task<ResultadoDoGateway> EncerrarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        Task.FromResult(ResultadoDoGateway.Falha(Aviso));

    public Task<ResultadoDoGateway> EnviarAsync(Guid empresaId, Guid numeroId, Guid mensagemId, string destino, string texto, IReadOnlyList<string> fotos, CancellationToken ct) =>
        Task.FromResult(ResultadoDoGateway.Falha(Aviso));
}
