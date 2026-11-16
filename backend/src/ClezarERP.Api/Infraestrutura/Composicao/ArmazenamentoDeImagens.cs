using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Api.Infraestrutura.Armazenamento;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Infra.Armazenamento;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;

namespace ClezarERP.Api.Infraestrutura.Composicao;

/// <summary>Liga o armazenamento de imagens escolhido pela configuração (<c>Armazenamento:Provedor</c>): pasta local ou Cloudflare R2.</summary>
public static class ArmazenamentoDeImagens
{
    public static IServiceCollection AddArmazenamentoDeImagens(this IServiceCollection services, IConfiguration configuration)
    {
        var secao = configuration.GetSection(ArmazenamentoOptions.Secao);
        services.AddOptions<ArmazenamentoOptions>()
            .Bind(secao)
            .Validate(o => o.Provedor != ProvedorDeArmazenamento.R2 || (o.R2.ServiceUrl.StartsWith("https://", StringComparison.Ordinal) && o.R2.UrlPublica.StartsWith("https://", StringComparison.Ordinal) && o.R2.Bucket != "" && o.R2.AccessKeyId != "" && o.R2.SecretAccessKey != ""),
                "Com Armazenamento:Provedor = R2, informe R2:ServiceUrl, R2:UrlPublica (https), R2:Bucket, R2:AccessKeyId e R2:SecretAccessKey.")
            .ValidateOnStart();

        services.AddHttpContextAccessor();
        if (secao.Get<ArmazenamentoOptions>()?.Provedor == ProvedorDeArmazenamento.R2)
        {
            services.AddSingleton<ArmazenamentoR2>();
            services.AddSingleton<IArmazenamentoDeImagens>(p => new ArmazenamentoComIntegracao(p.GetRequiredService<ArmazenamentoR2>(), p.GetRequiredService<IConfiguracaoDeIntegracoes>()));
        }
        else
        {
            services.AddSingleton<ArmazenamentoLocal>();
            services.AddSingleton<IArmazenamentoDeImagens>(p => new ArmazenamentoComIntegracao(p.GetRequiredService<ArmazenamentoLocal>(), p.GetRequiredService<IConfiguracaoDeIntegracoes>()));
        }

        return services;
    }

    /// <summary>No provedor Local, serve a pasta das imagens em <c>/imagens</c>. Sem login, como o bucket público do R2.</summary>
    public static WebApplication UseArmazenamentoLocal(this WebApplication app)
    {
        var opcoes = app.Services.GetRequiredService<IOptions<ArmazenamentoOptions>>().Value;
        if (opcoes.Provedor != ProvedorDeArmazenamento.Local)
        {
            return app;
        }

        var pasta = Path.GetFullPath(opcoes.PastaLocalEfetiva);
        Directory.CreateDirectory(pasta);
        app.UseStaticFiles(new StaticFileOptions { FileProvider = new PhysicalFileProvider(pasta), RequestPath = ArmazenamentoLocal.Caminho });
        return app;
    }
}
