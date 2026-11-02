using ClezarERP.Api.Infraestrutura.Desenvolvimento;
using ClezarERP.Api.Infraestrutura.Observabilidade;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Composicao;

/// <summary>Os comandos de uma execução só da API (<c>--migrar</c> e <c>--semear</c>), que rodam e saem sem subir o servidor.</summary>
internal static class ComandosDeManutencao
{
    /// <summary>
    /// Modo "migrar": aplica as migrations pendentes e sai. Roda como serviço de uma execução no compose,
    /// com a conexão do dono do schema (a aplicação em si usa o papel clezar_app, que não altera o schema).
    /// Com "--semear" (só em Development) também cria os dados de exemplo da seção "Semente".
    /// </summary>
    /// <returns>Verdadeiro se um comando rodou (e a API não deve subir).</returns>
    public static async Task<bool> ExecutarAsync(WebApplication app, string[] args)
    {
        if (!args.Contains("--migrar") && !args.Contains("--semear"))
        {
            return false;
        }

        await using var escopo = app.Services.CreateAsyncScope();
        var contexto = escopo.ServiceProvider.GetRequiredService<ClezarDbContext>();
        await contexto.Database.MigrateAsync();
        Mensagens.MigracoesAplicadas(app.Logger);

        if (args.Contains("--semear"))
        {
            if (!app.Environment.IsDevelopment())
            {
                throw new InvalidOperationException("--semear só é permitido em Development.");
            }

            var opcoes = app.Configuration.GetSection("Semente").Get<OpcoesDeSemente>() ?? new OpcoesDeSemente();
            await SemeadorDeDesenvolvimento.SemearAsync(app.Configuration.GetConnectionString("Default")!, opcoes, app.Logger);
        }

        return true;
    }
}
