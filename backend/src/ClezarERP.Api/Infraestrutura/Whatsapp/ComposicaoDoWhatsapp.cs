using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Whatsapp.Conversas;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Mensagens;
using ClezarERP.Application.Whatsapp.Numeros;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Infra.Services.Whatsapp;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>Liga o WhatsApp automático (ADR 0018). Sem <c>Whatsapp:Worker:Url</c> e <c>Segredo</c>, o gateway avisa que não está configurado e não há varredura.</summary>
public static class ComposicaoDoWhatsapp
{
    public static IServiceCollection AddWhatsapp(this IServiceCollection services, IConfiguration configuration)
    {
        var opcoes = configuration.GetSection(WhatsappWorkerOptions.Secao).Get<WhatsappWorkerOptions>() ?? new WhatsappWorkerOptions();
        services.AddOptions<WhatsappWorkerOptions>().Bind(configuration.GetSection(WhatsappWorkerOptions.Secao));
        services.TryAddSingleton(TimeProvider.System);

        services.AddSingleton<EventosDeWhatsapp>();
        services.AddSingleton<IPublicadorDeEventosDeWhatsapp>(p => p.GetRequiredService<EventosDeWhatsapp>());
        services.AddSingleton<IOuvinteDeEventosDeWhatsapp>(p => p.GetRequiredService<EventosDeWhatsapp>());
        services.AddScoped<INumerosDeWhatsappService, NumerosDeWhatsappService>();
        services.AddScoped<IFilaDeWhatsappService, FilaDeWhatsappService>();
        services.AddScoped<IDespachanteDeWhatsapp, DespachanteDeWhatsapp>();
        services.AddScoped<IEventosDoWorkerService, EventosDoWorkerService>();
        services.AddScoped<IRecebimentoDeMensagensService, RecebimentoDeMensagensService>();
        services.AddScoped<IConversasDeWhatsappService, ConversasDeWhatsappService>();

        if (opcoes.Configurado)
        {
            if (!Uri.TryCreate(opcoes.Url, UriKind.Absolute, out var url) || url.Scheme is not ("http" or "https"))
            {
                throw new InvalidOperationException("Whatsapp:Worker:Url precisa ser um endereço http ou https.");
            }

            services.AddHttpClient<IGatewayDoWhatsapp, GatewayDoWhatsappHttp>(http =>
            {
                http.BaseAddress = new Uri(url.AbsoluteUri.TrimEnd('/') + "/");
                http.Timeout = TimeSpan.FromSeconds(10);
                http.DefaultRequestHeaders.Add(WhatsappWorkerOptions.CabecalhoDoSegredo, opcoes.Segredo);
            });
            services.AddHostedService<VarredorDeWhatsapp>();
        }
        else
        {
            services.AddSingleton<IGatewayDoWhatsapp, GatewayDoWhatsappNaoConfigurado>();
        }

        return services;
    }
}
