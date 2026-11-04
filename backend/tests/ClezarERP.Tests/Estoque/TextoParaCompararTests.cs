using ClezarERP.Domain.Textos;

namespace ClezarERP.Tests.Estoque;

public sealed class TextoParaCompararTests
{
    [Theory]
    [InlineData("Coleção", "colecao")]
    [InlineData("VERÃO", "verao")]
    [InlineData("Pijama Açaí", "pijama acai")]
    [InlineData("Ñandú", "nandu")]
    [InlineData("sem acento 123", "sem acento 123")]
    public void Tira_acentos_e_poe_em_minusculas(string texto, string esperado) =>
        Assert.Equal(esperado, TextoParaComparar.Normalizar(texto));

    [Fact]
    public void Comparar_ignora_caixa_e_acento_na_ordem_alfabetica()
    {
        string[] nomes = ["Zebra", "Árvore", "arara", "Coleção", "Colcha"];

        Assert.Equal(["arara", "Árvore", "Colcha", "Coleção", "Zebra"], nomes.OrderBy(n => n, Comparer<string>.Create(TextoParaComparar.Comparar)));
    }
}
