using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using ClezarERP.Application.Estoque.Imagens;
using Microsoft.Extensions.Options;

namespace ClezarERP.Infra.Armazenamento;

/// <summary>
/// Imagens no Cloudflare R2, pela API compatível com S3. O bucket tem leitura pública: o endereço é a URL pública mais a chave
/// (um GUID, impossível de adivinhar). O arquivo nunca muda depois de gravado, então o navegador pode guardá-lo para sempre.
/// </summary>
public sealed class ArmazenamentoR2 : IArmazenamentoDeImagens, IDisposable
{
    private readonly R2Options _r2;
    private readonly AmazonS3Client _cliente;
    private readonly string _pasta;

    public ArmazenamentoR2(IOptions<ArmazenamentoOptions> opcoes)
        : this(opcoes.Value.R2)
    {
    }

    public ArmazenamentoR2(R2Options r2)
    {
        _r2 = r2;
        var (endereco, pasta) = Separar(r2.ServiceUrl);
        _pasta = pasta;
        _cliente = new AmazonS3Client(
            _r2.AccessKeyId,
            _r2.SecretAccessKey,
            new AmazonS3Config
            {
                ServiceURL = endereco,
                ForcePathStyle = true,
                AuthenticationRegion = "auto",
                // O R2 não aceita os checksums extras que o SDK passou a mandar por padrão.
                RequestChecksumCalculation = RequestChecksumCalculation.WHEN_REQUIRED,
                ResponseChecksumValidation = ResponseChecksumValidation.WHEN_REQUIRED,
            });
    }

    public async Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct)
    {
        using var fluxo = new MemoryStream(conteudo);
        var pedido = new PutObjectRequest { BucketName = _r2.Bucket, Key = ChaveNoBucket(chave), InputStream = fluxo, ContentType = tipoDoArquivo, DisablePayloadSigning = true };
        pedido.Headers.CacheControl = "public, max-age=31536000, immutable";
        await _cliente.PutObjectAsync(pedido, ct);
    }

    public async Task<byte[]?> LerAsync(string chave, CancellationToken ct)
    {
        try
        {
            using var resposta = await _cliente.GetObjectAsync(new GetObjectRequest { BucketName = _r2.Bucket, Key = ChaveNoBucket(chave) }, ct);
            using var memoria = new MemoryStream();
            await resposta.ResponseStream.CopyToAsync(memoria, ct);
            return memoria.ToArray();
        }
        catch (AmazonS3Exception e) when (e.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }

    public async Task ExcluirAsync(string chave, CancellationToken ct) =>
        await _cliente.DeleteObjectAsync(new DeleteObjectRequest { BucketName = _r2.Bucket, Key = ChaveNoBucket(chave) }, ct);

    public string UrlDe(string chave)
    {
        var publica = _r2.UrlPublica.TrimEnd('/');
        // Endereço público que já termina na pasta não a repete.
        var jaTemAPasta = _pasta.Length > 0 && publica.EndsWith($"/{_pasta}", StringComparison.Ordinal);
        return $"{publica}/{(jaTemAPasta ? chave : ChaveNoBucket(chave))}";
    }

    /// <summary>Onde o arquivo fica dentro do bucket: na raiz ou na pasta que veio no fim do endereço da API.</summary>
    public string ChaveNoBucket(string chave) => _pasta.Length == 0 ? chave : $"{_pasta}/{chave}";

    private static (string Endereco, string Pasta) Separar(string serviceUrl) =>
        Uri.TryCreate(serviceUrl, UriKind.Absolute, out var uri)
            ? (uri.GetLeftPart(UriPartial.Authority), Uri.UnescapeDataString(uri.AbsolutePath.Trim('/')))
            : (serviceUrl, "");

    public void Dispose() => _cliente.Dispose();
}
