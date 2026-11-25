using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Whatsapp;

public enum DirecaoDaMensagem
{
    Recebida,

    /// <summary>Saiu deste número, pelo ERP ou pelo celular.</summary>
    Enviada,
}

public enum TipoDeConteudo
{
    Texto,

    Foto,

    /// <summary>Áudio, vídeo, documento e o resto: só o aviso, o conteúdo se vê no celular.</summary>
    Outro,
}

/// <summary>Uma mensagem que de fato passou pelo WhatsApp. A fila de envio é outra coisa (<see cref="MensagemDeWhatsapp"/>).</summary>
public sealed class MensagemDaConversa : EntidadeTenant
{
    public const int TamanhoMaximoDoTexto = 8000;

    public const int TamanhoMaximoDoId = 200;

    public Guid ConversaId { get; set; }

    public ConversaDeWhatsapp? Conversa { get; set; }

    public Guid NumeroId { get; set; }

    /// <summary>O id que o WhatsApp deu: o worker pode repetir o aviso e a mensagem não entra duas vezes.</summary>
    public string IdNoWhatsapp { get; set; } = string.Empty;

    public DirecaoDaMensagem Direcao { get; set; }

    public TipoDeConteudo Tipo { get; set; }

    public string Texto { get; set; } = string.Empty;

    /// <summary>A chave da foto no armazenamento (ADR 0008), quando ela veio junto.</summary>
    public string? FotoChave { get; set; }

    /// <summary>Quando a mensagem foi mandada, pelo relógio do WhatsApp.</summary>
    public DateTime Em { get; set; }
}
