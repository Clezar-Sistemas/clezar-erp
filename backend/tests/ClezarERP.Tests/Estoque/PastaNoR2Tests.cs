using ClezarERP.Infra.Armazenamento;

namespace ClezarERP.Tests.Estoque;

/// <summary>A pasta vem no fim do endereço da API (ADR 0008).</summary>
public sealed class PastaNoR2Tests
{
    [Theory]
    [InlineData("https://conta.r2.cloudflarestorage.com", "https://fotos.exemplo", "a/b.png", "https://fotos.exemplo/a/b.png")]
    [InlineData("https://conta.r2.cloudflarestorage.com/", "https://fotos.exemplo/", "a/b.png", "https://fotos.exemplo/a/b.png")]
    [InlineData("https://conta.r2.cloudflarestorage.com/erp", "https://fotos.exemplo", "erp/a/b.png", "https://fotos.exemplo/erp/a/b.png")]
    [InlineData("https://conta.r2.cloudflarestorage.com/erp/", "https://fotos.exemplo/erp", "erp/a/b.png", "https://fotos.exemplo/erp/a/b.png")]
    public void Pasta_entra_na_chave_e_no_endereco_publico(string api, string publica, string noBucket, string endereco)
    {
        using var r2 = new ArmazenamentoR2(new R2Options { ServiceUrl = api, Bucket = "balde", UrlPublica = publica, AccessKeyId = "id", SecretAccessKey = "segredo" });

        Assert.Equal(noBucket, r2.ChaveNoBucket("a/b.png"));
        Assert.Equal(endereco, r2.UrlDe("a/b.png"));
    }
}
