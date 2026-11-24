using System.Net.Http.Json;
using ClezarERP.Application.Whatsapp.Gateway;

namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>Fala com o worker Node por HTTP. Falha de rede ou resposta de erro volta como <see cref="ResultadoDoGateway"/>, nunca como exceção.</summary>
public sealed class GatewayDoWhatsappHttp(HttpClient http) : IGatewayDoWhatsapp
{
    public Task<ResultadoDoGateway> IniciarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        PostarAsync($"sessoes/{numeroId}/iniciar", new { empresaId }, ct);

    public Task<ResultadoDoGateway> EncerrarSessaoAsync(Guid empresaId, Guid numeroId, CancellationToken ct) =>
        PostarAsync($"sessoes/{numeroId}/encerrar", new { empresaId }, ct);

    public Task<ResultadoDoGateway> EnviarAsync(Guid empresaId, Guid numeroId, Guid mensagemId, string destino, string texto, IReadOnlyList<string> fotos, CancellationToken ct) =>
        PostarAsync("mensagens", new { empresaId, numeroId, mensagemId, destino, texto, fotos }, ct);

    private async Task<ResultadoDoGateway> PostarAsync(string caminho, object corpo, CancellationToken ct)
    {
        try
        {
            using var resposta = await http.PostAsJsonAsync(new Uri(caminho, UriKind.Relative), corpo, ct);
            return resposta.IsSuccessStatusCode ? ResultadoDoGateway.Sucesso : ResultadoDoGateway.Falha($"O serviço de WhatsApp recusou o pedido ({(int)resposta.StatusCode}).");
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
