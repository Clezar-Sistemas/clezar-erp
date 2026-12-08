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

    public ArmazenamentoR2(IOptions<ArmazenamentoOptions> opcoes)
        : this(opcoes.Value.R2)
    {
    }

    public ArmazenamentoR2(R2Options r2)
    {
        _r2 = r2;
        _cliente = new AmazonS3Client(
            _r2.AccessKeyId,
            _r2.SecretAccessKey,
            new AmazonS3Config
            {
                ServiceURL = _r2.ServiceUrl,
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
        var pedido = new PutObjectRequest { BucketName = _r2.Bucket, Key = chave, InputStream = fluxo, ContentType = tipoDoArquivo, DisablePayloadSigning = true };
        pedido.Headers.CacheControl = "public, max-age=31536000, immutable";
        await _cliente.PutObjectAsync(pedido, ct);
    }

    public async Task<byte[]?> LerAsync(string chave, CancellationToken ct)
    {
        try
        {
            using var resposta = await _cliente.GetObjectAsync(new GetObjectRequest { BucketName = _r2.Bucket, Key = chave }, ct);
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
        await _cliente.DeleteObjectAsync(new DeleteObjectRequest { BucketName = _r2.Bucket, Key = chave }, ct);

    public string UrlDe(string chave) => $"{_r2.UrlPublica.TrimEnd('/')}/{chave}";

    public void Dispose() => _cliente.Dispose();
}
