using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;

namespace ClezarERP.Application.Estoque.Produtos;

/// <summary>Linha da listagem. <c>Categoria</c> é o caminho completo ("Feminino › Adulto").</summary>
public sealed record ProdutoResumoDto(
    Guid Id,
    string Referencia,
    string Nome,
    Guid MarcaId,
    string Marca,
    Guid? CategoriaId,
    string? Categoria,
    Guid? ColecaoId,
    string? Colecao,
    Guid GradeId,
    string Grade,
    bool Fechado,
    decimal PrecoVarejo,
    decimal PrecoAtacado,
    bool Ativo,
    string? ImagemUrl);

/// <summary>Um SKU do produto, na ordem dos tamanhos da grade. Os preços só vêm preenchidos com o preço por tamanho ligado.</summary>
public sealed record SkuDto(Guid Id, Guid TamanhoId, string Tamanho, int Saldo, decimal? PrecoVarejo = null, decimal? PrecoAtacado = null);

public sealed record ProdutoDto(
    Guid Id,
    string Referencia,
    string Nome,
    Guid MarcaId,
    string Marca,
    Guid? CategoriaId,
    string? Categoria,
    Guid? ColecaoId,
    string? Colecao,
    Guid? ComposicaoId,
    string? Composicao,
    bool Fechado,
    Guid GradeId,
    string Grade,
    decimal PrecoVarejo,
    decimal PrecoAtacado,
    bool PrecoPorTamanho,
    decimal? Custo,
    bool Ativo,
    IReadOnlyList<SkuDto> Skus,
    IReadOnlyList<ImagemDto> Imagens,
    IReadOnlyList<SeloDoProdutoDto> Selos,
    uint Versao);

public sealed record SeloDoProdutoDto(Guid Id, string Nome, string? ImagemUrl);

/// <summary>
/// Dados editáveis. <c>GradeId</c> só vale na criação: depois a grade do produto não muda (na atualização tem de ser a mesma).
/// <c>EstoqueInicial</c> também só vale na criação (vira uma movimentação de entrada); depois o saldo só muda pelas movimentações.
/// <c>Versao</c> é obrigatória na atualização (controle de edição concorrente). <c>SeloIds</c> nulo mantém os selos que o produto tem.
/// </summary>
public sealed record ProdutoRequest(
    string Referencia,
    string Nome,
    Guid MarcaId,
    Guid? CategoriaId,
    Guid? ColecaoId,
    Guid? ComposicaoId,
    bool Fechado,
    Guid GradeId,
    decimal PrecoVarejo,
    decimal PrecoAtacado,
    decimal? Custo,
    IReadOnlyList<EstoqueInicialRequest>? EstoqueInicial,
    uint? Versao,
    IReadOnlyList<Guid>? SeloIds = null,
    bool PrecoPorTamanho = false,
    IReadOnlyList<PrecoDoTamanhoRequest>? PrecosDosTamanhos = null);

/// <summary>
/// O preço de um tamanho (pelo nome, dentro da grade do produto). Em branco usa o preço do produto. Só vale com
/// <c>PrecoPorTamanho</c> ligado; a lista nula mantém os preços que os tamanhos têm.
/// </summary>
public sealed record PrecoDoTamanhoRequest(string Tamanho, decimal? PrecoVarejo, decimal? PrecoAtacado);

/// <summary>Quantas peças de um tamanho (pelo nome, dentro da grade do produto) já há no estoque ao cadastrar.</summary>
public sealed record EstoqueInicialRequest(string Tamanho, int Quantidade);

public enum FalhaDeProduto
{
    NaoEncontrado,
    ReferenciaEmUso,
    MarcaInvalida,
    CategoriaInvalida,
    ColecaoInvalida,
    ComposicaoInvalida,
    SeloInvalido,
    GradeInvalida,
    GradeNaoMuda,
    EstoqueInicialInvalido,
    PrecoDeTamanhoInvalido,
    ImagemNaoEncontrada,
    ImagemInvalida,
    LimiteDeImagens,
}

public sealed record ResultadoDeProduto(ProdutoDto? Valor, FalhaDeProduto? Falha)
{
    public bool Sucesso => Falha is null;

    public static ResultadoDeProduto Ok(ProdutoDto valor) => new(valor, null);

    public static ResultadoDeProduto Erro(FalhaDeProduto falha) => new(null, falha);
}

public interface IProdutoService
{
    /// <summary>O filtro <c>categoriaId</c> inclui as categorias de baixo da escolhida.</summary>
    Task<PaginaDeResultado<ProdutoResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeProduto> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeProduto> CriarAsync(ProdutoRequest dados, CancellationToken ct);

    Task<ResultadoDeProduto> AtualizarAsync(Guid id, ProdutoRequest dados, CancellationToken ct);

    Task<ResultadoDeProduto> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
