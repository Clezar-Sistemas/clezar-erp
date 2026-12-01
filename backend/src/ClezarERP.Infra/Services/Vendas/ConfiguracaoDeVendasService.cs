using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>A configuração de vendas da empresa: uma linha, criada na primeira gravação. Enquanto não existe, valem os padrões.</summary>
public sealed class ConfiguracaoDeVendasService(ClezarDbContext db) : IConfiguracaoDeVendasService
{
    private const int MaximoDoTexto = 500;
    private const int MaximoDeDias = 60;

    public async Task<ConfiguracaoDeVendasDto> ObterAsync(CancellationToken ct) =>
        Mapear(await db.ConfiguracoesDeVendas.AsNoTracking().FirstOrDefaultAsync(ct) ?? new ConfiguracaoDeVendas());

    public async Task<ResultadoDeConfiguracao> SalvarAsync(ConfiguracaoDeVendasRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.DiasDeAlertaDeEncomenda is < 0 or > MaximoDeDias)
        {
            return new ResultadoDeConfiguracao(null, "diasDeAlertaDeEncomenda", $"O alerta vai de 0 a {MaximoDeDias} dias.");
        }

        if (dados.MensagemDeEncomendaParcial is { Length: > MaximoDoTexto } || dados.MensagemDeEncomendaConcluida is { Length: > MaximoDoTexto })
        {
            return new ResultadoDeConfiguracao(null, "mensagemDeEncomendaParcial", $"A mensagem tem no máximo {MaximoDoTexto} letras.");
        }

        if (!Enum.IsDefined(dados.IdentificacaoNoAviso))
        {
            return new ResultadoDeConfiguracao(null, "identificacaoNoAviso", "Escolha como o produto aparece no aviso.");
        }

        var configuracao = await db.ConfiguracoesDeVendas.FirstOrDefaultAsync(ct);
        if (configuracao is null)
        {
            configuracao = new ConfiguracaoDeVendas();
            db.ConfiguracoesDeVendas.Add(configuracao);
        }

        configuracao.PermitirVendaSemEstoque = dados.PermitirVendaSemEstoque;
        configuracao.AvisarVendaSemEstoque = dados.AvisarVendaSemEstoque;
        configuracao.DestacarTamanhosSemEstoque = dados.DestacarTamanhosSemEstoque;
        configuracao.DiasDeAlertaDeEncomenda = dados.DiasDeAlertaDeEncomenda;
        configuracao.IdentificacaoNoAviso = dados.IdentificacaoNoAviso;
        configuracao.MensagemDeEncomendaParcial = Texto(dados.MensagemDeEncomendaParcial);
        configuracao.MensagemDeEncomendaConcluida = Texto(dados.MensagemDeEncomendaConcluida);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return new ResultadoDeConfiguracao(null, Conflito: true);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas primeiras gravações ao mesmo tempo: o índice único da empresa decide.
            return new ResultadoDeConfiguracao(null, Conflito: true);
        }

        return new ResultadoDeConfiguracao(Mapear(configuracao));
    }

    private static string? Texto(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();

    private static ConfiguracaoDeVendasDto Mapear(ConfiguracaoDeVendas c) => new(
        c.PermitirVendaSemEstoque,
        c.AvisarVendaSemEstoque,
        c.DestacarTamanhosSemEstoque,
        c.DiasDeAlertaDeEncomenda,
        c.MensagemDeEncomendaParcial ?? ConfiguracaoDeVendas.MensagemDeEncomendaParcialPadrao,
        c.MensagemDeEncomendaConcluida ?? ConfiguracaoDeVendas.MensagemDeEncomendaConcluidaPadrao,
        c.IdentificacaoNoAviso);
}
