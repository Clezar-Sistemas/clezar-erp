namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>Como a API fala com o worker do whatsapp-web.js (ADR 0018). Sem <see cref="Url"/>, o WhatsApp automático fica desligado.</summary>
public sealed class WhatsappWorkerOptions
{
    public const string Secao = "Whatsapp:Worker";

    /// <summary>Endereço do worker, por exemplo <c>http://localhost:3100</c>.</summary>
    public string Url { get; set; } = "";

    /// <summary>Segredo compartilhado: a API o manda ao worker e o worker o manda de volta nos eventos. Em produção, vem de variável de ambiente.</summary>
    public string Segredo { get; set; } = "";

    /// <summary>De quanto em quanto tempo a API revê a fila de todas as empresas (o que ficou preso, o que esperava o número conectar).</summary>
    public int SegundosEntreVarreduras { get; set; } = 30;

    public bool Configurado => Url != "" && Segredo != "";

    public const string CabecalhoDoSegredo = "X-Worker-Segredo";
}
