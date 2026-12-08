using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Infra.Armazenamento;
using Microsoft.Extensions.Options;

namespace ClezarERP.Api.Infraestrutura.Armazenamento;

/// <summary>
/// Imagens numa pasta, para desenvolvimento. A API serve a pasta em <c>/imagens</c>, e o endereço sai da requisição em curso
/// (assim funciona também quando a API é aberta por outro nome, como num túnel). O nome do arquivo é um GUID: ninguém o adivinha.
/// </summary>
public sealed class ArmazenamentoLocal(IOptions<ArmazenamentoOptions> opcoes, IHttpContextAccessor http) : IArmazenamentoDeImagens
{
    public const string Caminho = "/imagens";

    private readonly string _pasta = Path.GetFullPath(opcoes.Value.PastaLocalEfetiva);

    public async Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct)
    {
        var arquivo = CaminhoSeguro(chave);
        Directory.CreateDirectory(Path.GetDirectoryName(arquivo)!);
        await File.WriteAllBytesAsync(arquivo, conteudo, ct);
    }

    public async Task<byte[]?> LerAsync(string chave, CancellationToken ct)
    {
        var arquivo = CaminhoSeguro(chave);
        return File.Exists(arquivo) ? await File.ReadAllBytesAsync(arquivo, ct) : null;
    }

    public Task ExcluirAsync(string chave, CancellationToken ct)
    {
        File.Delete(CaminhoSeguro(chave));
        return Task.CompletedTask;
    }

    public string UrlDe(string chave)
    {
        var requisicao = http.HttpContext?.Request;
        // O esquema já vem corrigido pelo tratamento dos cabeçalhos de proxy (ProxyConfiavel), só quando o proxy é de confiança.
        var esquema = requisicao?.Scheme ?? "http";
        var origem = requisicao is null ? "" : $"{esquema}://{requisicao.Host}";
        return $"{origem}{Caminho}/{chave}";
    }

    /// <summary>A chave vira um arquivo dentro da pasta, e nunca fora dela (nada de "..").</summary>
    private string CaminhoSeguro(string chave)
    {
        var caminho = Path.GetFullPath(Path.Combine(_pasta, chave));
        if (!caminho.StartsWith(_pasta + Path.DirectorySeparatorChar, StringComparison.Ordinal))
        {
            throw new ArgumentException("Chave de imagem inválida.", nameof(chave));
        }

        return caminho;
    }
}
