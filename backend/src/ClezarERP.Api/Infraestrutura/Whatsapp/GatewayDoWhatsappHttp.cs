using System.Net;
using System.Net.Http.Json;
using ClezarERP.Application.Whatsapp.Gateway;

namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>Fala com o worker central por HTTP (ADR 0031). Falha de rede ou resposta de erro volta como <see cref="ResultadoDoGateway"/>, nunca como exceção.</summary>
public sealed class GatewayDoWhatsappHttp(HttpClient http) : IGatewayDoWhatsapp
{
    public Task<ResultadoDoGateway> IniciarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        PostarAsync($"sessoes/{numeroId}/iniciar", new { empresaId }, "O serviço de WhatsApp chegou ao limite de números conectados.", ct);

    public Task<ResultadoDoGateway> EncerrarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        PostarAsync($"sessoes/{numeroId}/encerrar", new { empresaId }, null, ct);

    public Task<ResultadoDoGateway> EnviarAsync(Guid empresaId, Guid numeroId, Guid mensagemId, string destino, string texto, IReadOnlyList<string> fotos, CancellationToken ct) =>
        PostarAsync("mensagens", new { empresaId, numeroId, mensagemId, destino, texto, fotos }, "O número ainda não está conectado no serviço de WhatsApp.", ct);

    private async Task<ResultadoDoGateway> PostarAsync(string caminho, object corpo, string? motivoDoConflito, CancellationToken ct)
    {
        try
        {
            using var resposta = await http.PostAsJsonAsync(new Uri(caminho, UriKind.Relative), corpo, ct);
            return resposta.StatusCode switch
            {
                _ when resposta.IsSuccessStatusCode => ResultadoDoGateway.Sucesso,
                HttpStatusCode.TooManyRequests => ResultadoDoGateway.LimiteDiario("O limite diário de mensagens foi atingido. O envio é retomado depois."),
                HttpStatusCode.Conflict when motivoDoConflito is not null => ResultadoDoGateway.Falha(motivoDoConflito),
                HttpStatusCode.Unauthorized => ResultadoDoGateway.Falha("O serviço de WhatsApp não aceitou a chave do sistema."),
                _ => ResultadoDoGateway.Falha($"O serviço de WhatsApp recusou o pedido ({(int)resposta.StatusCode})."),
            };
        }
        catch (HttpRequestException)
        {
            return ResultadoDoGateway.Falha("O serviço de WhatsApp está fora do ar.");
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            return ResultadoDoGateway.Falha("O serviço de WhatsApp não respondeu a tempo.");
        }
    }
}
