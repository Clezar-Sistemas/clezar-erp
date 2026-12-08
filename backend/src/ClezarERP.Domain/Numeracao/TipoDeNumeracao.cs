namespace ClezarERP.Domain.Numeracao;

/// <summary>Documentos que recebem número sequencial próprio por empresa.</summary>
public enum TipoDeNumeracao
{
    Venda,
    Encomenda,
    Ficha,
    ContaReceber,
    ContaPagar,
    Compra,
    Substituicao,
    Devolucao,
}

public static class TipoDeNumeracaoExtensoes
{
    /// <summary>Prefixo padrão da referência visual (VEN-000001). Será configurável por empresa.</summary>
    public static string PrefixoPadrao(this TipoDeNumeracao tipo) => tipo switch
    {
        TipoDeNumeracao.Venda => "VEN",
        TipoDeNumeracao.Encomenda => "ENC",
        TipoDeNumeracao.Ficha => "FIC",
        TipoDeNumeracao.ContaReceber => "CR",
        TipoDeNumeracao.ContaPagar => "CP",
        TipoDeNumeracao.Compra => "CMP",
        TipoDeNumeracao.Substituicao => "SUB",
        TipoDeNumeracao.Devolucao => "DEV",
        _ => throw new ArgumentOutOfRangeException(nameof(tipo)),
    };

    /// <summary>Nome estável gravado no banco (não depende do valor numérico do enum).</summary>
    public static string Chave(this TipoDeNumeracao tipo) => tipo.ToString().ToLowerInvariant();
}
