using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Vendas;

/// <summary>
/// As escolhas da empresa para vender: o que fazer com venda sem saldo, o alerta de prazo das encomendas e as mensagens de WhatsApp.
/// Uma linha por empresa (índice único em <c>empresa_id</c>); a empresa que ainda não gravou nada usa os padrões.
/// </summary>
public sealed class ConfiguracaoDeVendas : EntidadeTenant
{
    public const int DiasDeAlertaPadrao = 3;

    public const string MensagemDeEncomendaParcialPadrao = "Olá, {cliente}! Parte da sua encomenda {referencia} já está pronta para retirada.";

    public const string MensagemDeEncomendaConcluidaPadrao = "Olá, {cliente}! Sua encomenda {referencia} está pronta.";

    /// <summary>Deixa vender mais do que há em saldo (o saldo fica negativo). Desligado, a venda sem saldo é recusada.</summary>
    public bool PermitirVendaSemEstoque { get; set; }

    /// <summary>Avisa, na venda, que o tamanho não tem saldo (só faz sentido com a venda sem estoque permitida).</summary>
    public bool AvisarVendaSemEstoque { get; set; } = true;

    /// <summary>Como o produto é chamado no aviso de falta de saldo.</summary>
    public IdentificacaoNoAviso IdentificacaoNoAviso { get; set; }

    /// <summary>Destaca, na escolha dos tamanhos, os que estão sem saldo.</summary>
    public bool DestacarTamanhosSemEstoque { get; set; } = true;

    /// <summary>Quantos dias antes da previsão de entrega a encomenda passa a ser "próxima do prazo".</summary>
    public int DiasDeAlertaDeEncomenda { get; set; } = DiasDeAlertaPadrao;

    /// <summary>O texto da mensagem de encomenda parcialmente pronta; vazio, vale o padrão. <c>{cliente}</c> e <c>{referencia}</c> são trocados.</summary>
    public string? MensagemDeEncomendaParcial { get; set; }

    public string? MensagemDeEncomendaConcluida { get; set; }
}

/// <summary>Como o aviso de falta de saldo chama o produto: pela referência, pela descrição ou só "Produto".</summary>
public enum IdentificacaoNoAviso
{
    Referencia,
    Descricao,
    Nenhuma,
}
