using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Infra.Armazenamento;

namespace ClezarERP.Tests.Estoque;

/// <summary>Chave que já é um endereço http(s): vale como está e nunca chega ao armazenamento de verdade.</summary>
public sealed class ArmazenamentoComEnderecoDiretoTests
{
    private sealed class ArmazenamentoQueFalha : IArmazenamentoDeImagens
    {
        public Task SalvarAsync(string chave, byte[] conteudo, string tipoDoArquivo, CancellationToken ct) => throw new InvalidOperationException();

        public Task<byte[]?> LerAsync(string chave, CancellationToken ct) => throw new InvalidOperationException();

        public Task ExcluirAsync(string chave, CancellationToken ct) => throw new InvalidOperationException();

        public string UrlDe(string chave) => $"https://armazenamento.exemplo/{chave}";
    }

    private sealed class SemIntegracoes : IConfiguracaoDeIntegracoes
    {
        public IReadOnlyDictionary<string, string>? Obter(string chave) => null;

        public Task RecarregarAsync(CancellationToken ct) => Task.CompletedTask;
    }

    [Fact]
    public async Task Endereco_direto_volta_como_esta_e_nao_toca_no_armazenamento()
    {
        using var armazenamento = new ArmazenamentoComIntegracao(new ArmazenamentoQueFalha(), new SemIntegracoes());
        const string endereco = "https://picsum.photos/seed/R1001-0/800/1000";

        Assert.Equal(endereco, armazenamento.UrlDe(endereco));
        await armazenamento.ExcluirAsync(endereco, CancellationToken.None);
        Assert.Null(await armazenamento.LerAsync(endereco, CancellationToken.None));
    }

    [Fact]
    public void Chave_comum_continua_virando_o_endereco_do_armazenamento()
    {
        using var armazenamento = new ArmazenamentoComIntegracao(new ArmazenamentoQueFalha(), new SemIntegracoes());

        Assert.Equal("https://armazenamento.exemplo/emp/arq.jpg", armazenamento.UrlDe("emp/arq.jpg"));
    }
}
