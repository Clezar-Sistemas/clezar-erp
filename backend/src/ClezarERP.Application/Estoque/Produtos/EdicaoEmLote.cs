namespace ClezarERP.Application.Estoque.Produtos;

public enum TipoDeAjusteDePreco
{
    /// <summary>O preço do produto passa a ser o valor informado (os preços próprios dos tamanhos não mudam).</summary>
    ValorNovo,

    /// <summary>Percentual sobre o preço atual, para mais (positivo) ou para menos (negativo); vale também para os preços dos tamanhos.</summary>
    Percentual,
}

public sealed record AjusteDePreco(TipoDeAjusteDePreco Tipo, decimal Valor)
{
    public decimal Aplicar(decimal atual) =>
        Tipo == TipoDeAjusteDePreco.ValorNovo ? Valor : decimal.Round(atual * (100m + Valor) / 100m, 2, MidpointRounding.AwayFromZero);
}

/// <summary>A mesma mudança em vários produtos. O que vier nulo (ou vazio) não muda.</summary>
public sealed record EdicaoEmLoteRequest(
    IReadOnlyList<Guid> ProdutoIds,
    AjusteDePreco? PrecoVarejo,
    AjusteDePreco? PrecoAtacado,
    Guid? CategoriaId,
    IReadOnlyList<Guid>? SelosAAdicionar,
    IReadOnlyList<Guid>? SelosARemover,
    bool? Ativo);

public sealed record EdicaoEmLoteDto(int Alterados);

/// <summary>Falha com o campo e a mensagem, ou quantos produtos foram alterados.</summary>
public sealed record ResultadoDaEdicaoEmLote(EdicaoEmLoteDto? Valor, string? Campo = null, string? Mensagem = null)
{
    public bool Sucesso => Valor is not null;
}

public interface IEdicaoEmLoteDeProdutoService
{
    /// <summary>Tudo ou nada: se um produto não pode receber a mudança, nenhum muda.</summary>
    Task<ResultadoDaEdicaoEmLote> AplicarAsync(EdicaoEmLoteRequest dados, CancellationToken ct);
}
