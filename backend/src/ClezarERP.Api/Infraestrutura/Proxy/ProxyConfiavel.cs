using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace ClezarERP.Api.Infraestrutura.Proxy;

/// <summary>
/// Atrás do Tailscale Serve (ADR 0001) o endereço que a API enxerga é o do proxy, não o do cliente: sem tratar os cabeçalhos
/// <c>X-Forwarded-*</c>, o limite de tentativas por IP vira um balde único para todo mundo. Só se confia nesses cabeçalhos quando
/// vêm de uma rede de proxy conhecida (<c>Proxy:RedesConfiaveis</c>); de qualquer outra origem eles são ignorados.
/// </summary>
internal static class ProxyConfiavel
{
    public const string Secao = "Proxy:RedesConfiaveis";

    /// <summary>
    /// O padrão cobre o loopback e as redes privadas, onde o proxy do host chega ao contêiner (a porta da API só é publicada no
    /// loopback do host, ver compose.yaml). Em outra topologia, restrinja pela configuração.
    /// </summary>
    internal static readonly string[] RedesPadrao = ["127.0.0.0/8", "::1/128", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];

    public static IServiceCollection AddProxyConfiavel(this IServiceCollection services, IConfiguration configuration)
    {
        var redes = configuration.GetSection(Secao).Get<string[]>() is { Length: > 0 } configuradas ? configuradas : RedesPadrao;
        services.Configure<ForwardedHeadersOptions>(opcoes =>
        {
            opcoes.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            opcoes.KnownIPNetworks.Clear();
            opcoes.KnownProxies.Clear();
            foreach (var rede in redes)
            {
                opcoes.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(rede));
            }
        });
        return services;
    }

    public static WebApplication UseProxyConfiavel(this WebApplication app)
    {
        // Antes do tratamento dos cabeçalhos, que os consome: aqui ainda se enxerga se a requisição passou por um proxy.
        app.UseMiddleware<RotaInternaSoSemProxyMiddleware>();
        app.UseForwardedHeaders();
        return app;
    }
}

/// <summary>
/// <c>/api/interno</c> é a porta do worker, que fala com a API direto pela rede do compose. Uma requisição que chega por proxy
/// (com <c>X-Forwarded-*</c>) veio de fora, pelo Tailscale Serve: a rota finge que não existe, mesmo com o segredo certo.
/// </summary>
internal sealed class RotaInternaSoSemProxyMiddleware(RequestDelegate proximo)
{
    private static readonly string[] CabecalhosDeProxy = ["X-Forwarded-For", "X-Forwarded-Host", "X-Forwarded-Proto", "Forwarded"];

    public Task InvokeAsync(HttpContext contexto)
    {
        ArgumentNullException.ThrowIfNull(contexto);
        if (contexto.Request.Path.StartsWithSegments("/api/interno", StringComparison.OrdinalIgnoreCase)
            && CabecalhosDeProxy.Any(contexto.Request.Headers.ContainsKey))
        {
            contexto.Response.StatusCode = StatusCodes.Status404NotFound;
            return Task.CompletedTask;
        }

        return proximo(contexto);
    }
}
