using ClezarERP.Application.Estoque.Produtos;

namespace ClezarERP.Tests.Estoque;

public sealed class EdicaoEmLoteTests
{
    [Theory]
    [InlineData(TipoDeAjusteDePreco.ValorNovo, 59.9, 40, 59.9)]
    [InlineData(TipoDeAjusteDePreco.Percentual, 10, 49.95, 54.95)]
    [InlineData(TipoDeAjusteDePreco.Percentual, -15, 50, 42.5)]
    public void Ajuste_de_preco_aplica_valor_novo_ou_percentual_em_centavos(TipoDeAjusteDePreco tipo, double valor, double atual, double esperado) =>
        Assert.Equal((decimal)esperado, new AjusteDePreco(tipo, (decimal)valor).Aplicar((decimal)atual));
}
