using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Whatsapp;

public enum StatusDaMensagem
{
    /// <summary>Na fila, esperando a vez do número.</summary>
    Pendente,

    /// <summary>Entregue ao worker, que está esperando e "digitando" antes de enviar.</summary>
    Enviando,

    Enviada,

    /// <summary>Acabaram as tentativas, ou saiu só uma parte (o texto foi e uma foto falhou): não tenta de novo para não repetir o que já chegou. O motivo fica em <see cref="MensagemDeWhatsapp.Erro"/>.</summary>
    Falhou,
}

/// <summary>Uma mensagem de texto na fila de um número. A fila é por número e anda em série (ADR 0018).</summary>
public sealed class MensagemDeWhatsapp : EntidadeTenant
{
    public const int MaximoDeTentativas = 3;

    public const int TamanhoMaximoDoTexto = 4000;

    /// <summary>Quantas fotos cabem numa mensagem (um álbum do WhatsApp).</summary>
    public const int MaximoDeFotos = 10;

    public Guid NumeroId { get; set; }

    public NumeroDeWhatsapp? Numero { get; set; }

    /// <summary>O telefone de destino, só dígitos com DDI.</summary>
    public string Destino { get; set; } = string.Empty;

    /// <summary>O texto. Pode ficar vazio quando a mensagem é só de fotos.</summary>
    public string Texto { get; set; } = string.Empty;

    /// <summary>Endereços das fotos que vão junto, na ordem. Sempre fotos da própria empresa (a API confere antes de aceitar).</summary>
    public List<string> Fotos { get; set; } = [];

    public StatusDaMensagem Status { get; set; } = StatusDaMensagem.Pendente;

    public int Tentativas { get; set; }

    /// <summary>Só pode sair depois desta hora (permite agendar e adiar para o dia seguinte).</summary>
    public DateTime EnviarApos { get; set; } = DateTime.UtcNow;

    public DateTime? EnviadaEm { get; set; }

    public string? Erro { get; set; }
}
