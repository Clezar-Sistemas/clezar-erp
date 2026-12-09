using ClezarERP.Application.Estoque.Produtos;

namespace ClezarERP.Application.Estoque.Imagens;

/// <summary>
/// Onde os arquivos de imagem ficam (ADR 0008): numa pasta, em desenvolvimento, ou no Cloudflare R2. O resto do sistema
/// só conhece a chave do arquivo; é aqui que ela vira endereço.
/// </summary>
public interface IArmazenamentoDeImagens
{
    /// <param name="chave">Caminho do arquivo, com o prefixo da empresa.</param>
    Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct);

    /// <summary>Os bytes do arquivo; nulo se ele não existe.</summary>
    Task<byte[]?> LerAsync(string chave, CancellationToken ct);

    /// <summary>Apaga o arquivo; se ele já não existe, não há erro.</summary>
    Task ExcluirAsync(string chave, CancellationToken ct);

    /// <summary>O endereço (completo) pelo qual a tela mostra o arquivo.</summary>
    string UrlDe(string chave);
}

/// <summary>A foto como a tela a recebe: <c>Url</c> pronta para mostrar, e <c>Principal</c> para a de ordem 0.</summary>
public sealed record ImagemDto(Guid Id, string Url, bool Principal);

/// <summary>
/// Uma foto nova. <c>DadosBase64</c> são os bytes do arquivo (JPEG, PNG ou WebP) em base64; o tipo vale pelo conteúdo, não pelo
/// que o cliente disser. O desktop já reduz a foto (até ~1600 px) antes de enviar.
/// </summary>
public sealed record ImagemRequest(string DadosBase64);

/// <summary>As fotos do produto na ordem desejada: a primeira é a principal. Precisa trazer todas, uma vez cada.</summary>
public sealed record OrdemDasImagensRequest(IReadOnlyList<Guid> ImagemIds);

public interface IImagemDoProdutoService
{
    /// <summary>A primeira foto do produto vira a principal; depois dela, no máximo mais 4.</summary>
    Task<ResultadoDeProduto> AdicionarAsync(Guid produtoId, ImagemRequest dados, CancellationToken ct);

    /// <summary>Remove a foto (e o arquivo). Se era a principal, a próxima assume o lugar.</summary>
    Task<ResultadoDeProduto> RemoverAsync(Guid produtoId, Guid imagemId, CancellationToken ct);

    /// <summary>Faz desta a foto principal; as outras seguem na ordem em que estavam.</summary>
    Task<ResultadoDeProduto> TornarPrincipalAsync(Guid produtoId, Guid imagemId, CancellationToken ct);

    /// <summary>Põe as fotos na ordem pedida. Se a lista não for exatamente as fotos do produto, nada muda.</summary>
    Task<ResultadoDeProduto> ReordenarAsync(Guid produtoId, OrdemDasImagensRequest dados, CancellationToken ct);
}
