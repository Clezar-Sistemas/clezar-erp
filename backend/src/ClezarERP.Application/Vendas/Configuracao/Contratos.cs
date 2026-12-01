using ClezarERP.Domain.Entities.Vendas;

namespace ClezarERP.Application.Vendas.Configuracao;

/// <summary>As escolhas da empresa para vender. As mensagens vêm já com o padrão no lugar do que estiver vazio.</summary>
public sealed record ConfiguracaoDeVendasDto(
    bool PermitirVendaSemEstoque,
    bool AvisarVendaSemEstoque,
    bool DestacarTamanhosSemEstoque,
    int DiasDeAlertaDeEncomenda,
    string MensagemDeEncomendaParcial,
    string MensagemDeEncomendaConcluida,
    IdentificacaoNoAviso IdentificacaoNoAviso);

/// <summary>Grava as escolhas. Mensagem vazia volta ao texto padrão. <c>{cliente}</c> e <c>{referencia}</c> são trocados na hora de enviar.</summary>
public sealed record ConfiguracaoDeVendasRequest(
    bool PermitirVendaSemEstoque,
    bool AvisarVendaSemEstoque,
    bool DestacarTamanhosSemEstoque,
    int DiasDeAlertaDeEncomenda,
    string? MensagemDeEncomendaParcial,
    string? MensagemDeEncomendaConcluida,
    IdentificacaoNoAviso IdentificacaoNoAviso);

public sealed record ResultadoDeConfiguracao(ConfiguracaoDeVendasDto? Valor, string? Campo = null, string? Mensagem = null, bool Conflito = false)
{
    public bool Sucesso => Valor is not null;
}

public interface IConfiguracaoDeVendasService
{
    /// <summary>A configuração da empresa; sem nada gravado ainda, os padrões.</summary>
    Task<ConfiguracaoDeVendasDto> ObterAsync(CancellationToken ct);

    Task<ResultadoDeConfiguracao> SalvarAsync(ConfiguracaoDeVendasRequest dados, CancellationToken ct);
}
