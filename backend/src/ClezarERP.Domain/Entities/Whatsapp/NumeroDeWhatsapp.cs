using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Whatsapp;

public enum StatusDoNumero
{
    /// <summary>Sem sessão aberta no WhatsApp.</summary>
    Desconectado,

    /// <summary>Sessão iniciada, esperando alguém ler o QR code no celular.</summary>
    AguardandoQr,

    /// <summary>Sessão aberta: o número pode enviar.</summary>
    Conectado,
}

/// <summary>
/// Um número de WhatsApp da empresa (ADR 0018): uma sessão própria no worker, com seu QR code. Só números secundários da loja,
/// porque a automação pode causar o banimento do número.
/// </summary>
public sealed class NumeroDeWhatsapp : EntidadeTenant
{
    public const int LimiteDiarioPadrao = 200;

    public const int LimiteDiarioMaximo = 1000;

    /// <summary>Como a loja chama o número ("Vendas", "Cobrança").</summary>
    public string Apelido { get; set; } = string.Empty;

    /// <summary>O telefone da conta, só dígitos com DDI. Vem do WhatsApp quando o número conecta.</summary>
    public string? Telefone { get; set; }

    public StatusDoNumero Status { get; set; } = StatusDoNumero.Desconectado;

    /// <summary>Quantas mensagens o número envia por dia; passou disso, o resto espera o dia seguinte.</summary>
    public int LimiteDiario { get; set; } = LimiteDiarioPadrao;
}
