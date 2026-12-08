using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Plataforma.Integracoes;

namespace ClezarERP.Infra.Armazenamento;

/// <summary>
/// Escolhe, a cada uso, onde as imagens vão: o Cloudflare R2 cadastrado na Administração (se estiver ativo e completo) ou o
/// armazenamento do servidor (<c>Armazenamento:Provedor</c>, ADR 0008). Mudar a integração vale já, sem reiniciar.
/// </summary>
public sealed class ArmazenamentoComIntegracao(IArmazenamentoDeImagens doServidor, IConfiguracaoDeIntegracoes integracoes) : IArmazenamentoDeImagens, IDisposable
{
    private readonly object _trava = new();
    private (string Assinatura, ArmazenamentoR2 Armazenamento)? _r2;

    public Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct) => Atual().SalvarAsync(chave, conteudo, tipoDoArquivo, ct);

    public Task<byte[]?> LerAsync(string chave, CancellationToken ct) => Atual().LerAsync(chave, ct);

    public Task ExcluirAsync(string chave, CancellationToken ct) => Atual().ExcluirAsync(chave, ct);

    public string UrlDe(string chave) => Atual().UrlDe(chave);

    public void Dispose() => _r2?.Armazenamento.Dispose();

    private IArmazenamentoDeImagens Atual()
    {
        if (integracoes.Obter(CatalogoDeIntegracoes.CloudflareR2) is not { } valores)
        {
            return doServidor;
        }

        var assinatura = string.Join('|', valores.OrderBy(v => v.Key, StringComparer.Ordinal).Select(v => $"{v.Key}={v.Value}"));
        lock (_trava)
        {
            if (_r2 is not { } atual || atual.Assinatura != assinatura)
            {
                _r2?.Armazenamento.Dispose();
                _r2 = (assinatura, new ArmazenamentoR2(new R2Options
                {
                    ServiceUrl = valores["serviceUrl"],
                    Bucket = valores["bucket"],
                    UrlPublica = valores["urlPublica"],
                    AccessKeyId = valores["accessKeyId"],
                    SecretAccessKey = valores["secretAccessKey"],
                }));
            }

            return _r2.Value.Armazenamento;
        }
    }
}
