using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Pessoas;

namespace ClezarERP.Domain.Entities.Whatsapp;

/// <summary>A conversa de um número da empresa com um contato (ADR 0019). Grupos e listas de transmissão não entram.</summary>
public sealed class ConversaDeWhatsapp : EntidadeTenant
{
    public const int TamanhoMaximoDoNome = 120;

    public const int TamanhoMaximoDaPrevia = 200;

    public Guid NumeroId { get; set; }

    public NumeroDeWhatsapp? Numero { get; set; }

    /// <summary>O telefone do contato na forma de <see cref="TelefoneDeWhatsapp.Canonico"/>.</summary>
    public string Telefone { get; set; } = string.Empty;

    /// <summary>O nome que o contato usa no WhatsApp.</summary>
    public string? Nome { get; set; }

    /// <summary>A foto de perfil atual do contato no armazenamento. O nome do arquivo muda quando a foto muda.</summary>
    public string? FotoDoPerfilChave { get; set; }

    /// <summary>Cliente escolhido à mão. Sem ele, o cliente é achado pelo telefone na hora de mostrar.</summary>
    public Guid? ClienteId { get; set; }

    public Cliente? Cliente { get; set; }

    /// <summary>Revendedor escolhido à mão. Sem ele, o revendedor é achado pelo telefone, como o cliente.</summary>
    public Guid? RevendedorId { get; set; }

    public Revendedor? Revendedor { get; set; }

    public string Previa { get; set; } = string.Empty;

    public DateTime UltimaMensagemEm { get; set; }

    public int NaoLidas { get; set; }
}
