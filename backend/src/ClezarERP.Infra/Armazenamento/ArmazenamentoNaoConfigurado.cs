using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Domain.Excecoes;

namespace ClezarERP.Infra.Armazenamento;

/// <summary>
/// Fora do desenvolvimento, sem o R2 não há onde guardar imagens: o envio é recusado com uma mensagem ao usuário, nunca cai no
/// disco do servidor (ADR 0008). Ler e apagar não fazem nada, para uma chave antiga não derrubar as telas.
/// </summary>
public sealed class ArmazenamentoNaoConfigurado : IArmazenamentoDeImagens
{
    public const string Mensagem = "O armazenamento de imagens não está configurado. Cadastre o Cloudflare R2 em Administração > Integrações.";

    public Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct) =>
        Task.FromException(new RegraDeNegocioException(Mensagem));

    public Task<byte[]?> LerAsync(string chave, CancellationToken ct) => Task.FromResult<byte[]?>(null);

    public Task ExcluirAsync(string chave, CancellationToken ct) => Task.CompletedTask;

    public string UrlDe(string chave) => "";
}
