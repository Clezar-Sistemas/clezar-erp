using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Api.Infraestrutura.Armazenamento;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Infra.Armazenamento;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;

namespace ClezarERP.Api.Infraestrutura.Composicao;

/// <summary>
/// Liga o armazenamento de imagens pelo ambiente (ADR 0008): no desenvolvimento, só a pasta local; fora dele, só o Cloudflare R2
/// (cadastrado na Administração ou por <c>Armazenamento:Provedor = R2</c>).
/// </summary>
public static class ArmazenamentoDeImagens
{
    public static IServiceCollection AddArmazenamentoDeImagens(this IServiceCollection services, IConfiguration configuration, IHostEnvironment ambiente)
    {
        var secao = configuration.GetSection(ArmazenamentoOptions.Secao);
        services.AddOptions<ArmazenamentoOptions>()
            .Bind(secao)
            .Validate(o => o.Provedor != ProvedorDeArmazenamento.R2 || (o.R2.ServiceUrl.StartsWith("https://", StringComparison.Ordinal) && o.R2.UrlPublica.StartsWith("https://", StringComparison.Ordinal) && o.R2.Bucket != "" && o.R2.AccessKeyId != "" && o.R2.SecretAccessKey != ""),
                "Com Armazenamento:Provedor = R2, informe R2:ServiceUrl, R2:UrlPublica (https), R2:Bucket, R2:AccessKeyId e R2:SecretAccessKey.")
            .ValidateOnStart();

        services.AddHttpContextAccessor();
        if (ambiente.IsDevelopment())
        {
            services.AddSingleton<ArmazenamentoLocal>();
            services.AddSingleton<IArmazenamentoDeImagens>(p => new ArmazenamentoComIntegracao(p.GetRequiredService<ArmazenamentoLocal>(), new SemIntegracoes()));
            return services;
        }

        if (secao.Get<ArmazenamentoOptions>()?.Provedor == ProvedorDeArmazenamento.R2)
        {
            services.AddSingleton<ArmazenamentoR2>();
            services.AddSingleton<IArmazenamentoDeImagens>(p => new ArmazenamentoComIntegracao(p.GetRequiredService<ArmazenamentoR2>(), p.GetRequiredService<IConfiguracaoDeIntegracoes>()));
        }
        else
        {
            services.AddSingleton<IArmazenamentoDeImagens>(p => new ArmazenamentoComIntegracao(new ArmazenamentoNaoConfigurado(), p.GetRequiredService<IConfiguracaoDeIntegracoes>()));
        }

        return services;
    }

    /// <summary>No desenvolvimento, serve a pasta das imagens em <c>/imagens</c>. Sem login, como o bucket público do R2.</summary>
    public static WebApplication UseArmazenamentoLocal(this WebApplication app)
    {
        if (!app.Environment.IsDevelopment())
        {
            return app;
        }

        var opcoes = app.Services.GetRequiredService<IOptions<ArmazenamentoOptions>>().Value;
        var pasta = Path.GetFullPath(opcoes.PastaLocalEfetiva);
        Directory.CreateDirectory(pasta);
        app.UseStaticFiles(new StaticFileOptions { FileProvider = new PhysicalFileProvider(pasta), RequestPath = ArmazenamentoLocal.Caminho });
        return app;
    }
}
