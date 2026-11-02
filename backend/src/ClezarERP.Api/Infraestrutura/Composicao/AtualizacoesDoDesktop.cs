using Microsoft.Extensions.FileProviders;

namespace ClezarERP.Api.Infraestrutura.Composicao;

internal static class AtualizacoesDoDesktop
{
    /// <summary>
    /// Instaladores do desktop para o auto-update (electron-updater, feed genérico em /updates). Só leitura e anônimo:
    /// são binários do app, sem dados de ninguém. Habilitado quando Updates:Directory existe.
    /// </summary>
    public static WebApplication UseAtualizacoesDoDesktop(this WebApplication app)
    {
        var pasta = app.Configuration["Updates:Directory"];
        if (!string.IsNullOrWhiteSpace(pasta) && Directory.Exists(pasta))
        {
            app.UseStaticFiles(new StaticFileOptions
            {
                FileProvider = new PhysicalFileProvider(pasta),
                RequestPath = "/updates",
                ServeUnknownFileTypes = true,
            });
        }

        return app;
    }
}
