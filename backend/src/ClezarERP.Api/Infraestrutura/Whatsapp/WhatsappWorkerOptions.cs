namespace ClezarERP.Api.Infraestrutura.Whatsapp;

/// <summary>Como a API fala com o worker central de WhatsApp (ADR 0031). Sem <see cref="Url"/>, o WhatsApp automático fica desligado.</summary>
public sealed class WhatsappWorkerOptions
{
    public const string Secao = "Whatsapp:Worker";

    /// <summary>Endereço do worker, por exemplo <c>http://localhost:3110</c>.</summary>
    public string Url { get; set; } = "";

    /// <summary>A chave deste sistema, dada no cadastro pelo painel do worker: vai nos pedidos da API e volta nos avisos. Vem de variável de ambiente.</summary>
    public string Segredo { get; set; } = "";

    /// <summary>De quanto em quanto tempo a API revê a fila de todas as empresas (o que ficou preso, o que esperava o número conectar).</summary>
    public int SegundosEntreVarreduras { get; set; } = 30;

    public bool Configurado => Url != "" && Segredo != "";

    public const string CabecalhoDoSegredo = "X-Worker-Segredo";
}
