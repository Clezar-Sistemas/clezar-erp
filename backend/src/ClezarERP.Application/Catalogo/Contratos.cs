using System.Text.Json;
using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Estoque.Imagens;

namespace ClezarERP.Application.Catalogo;

public sealed record ModeloDeCatalogoResumoDto(Guid Id, string Nome, bool Ativo);

/// <summary><c>Imagens</c> dá o endereço de cada chave ("imagemChave") usada no documento.</summary>
public sealed record ModeloDeCatalogoDto(Guid Id, string Nome, bool Ativo, uint Versao, JsonElement Documento, IReadOnlyDictionary<string, string> Imagens) : ICadastroComNomeDto;

public sealed record ModeloDeCatalogoRequest(string Nome, uint? Versao, JsonElement Documento) : ICadastroComNomeRequest;

public interface IModeloDeCatalogoService : ICadastroComNomeService<ModeloDeCatalogoDto, ModeloDeCatalogoResumoDto, ModeloDeCatalogoRequest>;

public sealed record ImagemDoModeloDto(string Chave, string Url);

/// <summary>Os arquivos das imagens de um modelo (chave → base64), para levar o modelo a outra empresa.</summary>
public sealed record ArquivosDoModeloDto(IReadOnlyDictionary<string, string> Imagens);

public interface IImagemDoModeloService
{
    /// <summary>Os arquivos usados pelo modelo. Nulo quando o modelo não existe nesta empresa.</summary>
    Task<ArquivosDoModeloDto?> LerAsync(Guid modeloId, CancellationToken ct);

    /// <summary>Guarda uma imagem para usar num modelo. Nulo quando o arquivo não é uma imagem aceita.</summary>
    Task<ImagemDoModeloDto?> EnviarAsync(ImagemRequest dados, CancellationToken ct);
}

/// <summary>
/// O recorte do catálogo: o que estiver em qualquer das listas entra (a categoria traz as de baixo). Com as três vazias, entram
/// todos os produtos ativos.
/// </summary>
public sealed record SelecaoDoCatalogoRequest(
    IReadOnlyList<Guid>? CategoriaIds = null,
    IReadOnlyList<Guid>? ColecaoIds = null,
    IReadOnlyList<Guid>? ProdutoIds = null,
    bool SomenteComEstoque = false);

public sealed record EmpresaDoCatalogoDto(string Nome, string? LogoUrl, string? Cor, string? Whatsapp, string? Instagram, string? Endereco);

public sealed record SeloDoCatalogoDto(string Nome, string? ImagemUrl);

/// <summary>
/// <c>Tamanhos</c> são os da grade, em ordem; <c>TamanhosComEstoque</c>, os que têm saldo. <c>OutrasFotos</c> são as que vêm
/// depois da principal (<c>ImagemUrl</c>).
/// </summary>
public sealed record ProdutoDoCatalogoDto(
    Guid Id,
    string Referencia,
    string Nome,
    decimal PrecoVarejo,
    decimal PrecoAtacado,
    string? Colecao,
    string? Composicao,
    string? ImagemUrl,
    IReadOnlyList<string> Tamanhos,
    IReadOnlyList<string> TamanhosComEstoque,
    IReadOnlyList<SeloDoCatalogoDto> Selos,
    IReadOnlyList<string> OutrasFotos,
    DateTime CadastradoEm);

/// <summary>Uma seção do catálogo: a categoria (caminho completo) e seus produtos, por referência.</summary>
public sealed record SecaoDoCatalogoDto(string Nome, IReadOnlyList<ProdutoDoCatalogoDto> Produtos);

public sealed record DadosDoCatalogoDto(EmpresaDoCatalogoDto Empresa, IReadOnlyList<SecaoDoCatalogoDto> Secoes);

public interface IDadosDoCatalogoService
{
    Task<DadosDoCatalogoDto> MontarAsync(SelecaoDoCatalogoRequest selecao, CancellationToken ct);
}
