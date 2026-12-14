using ClezarERP.Api.Infraestrutura.Composicao;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Domain.Excecoes;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace ClezarERP.Tests.Estoque;

/// <summary>Desenvolvimento só usa o disco local; fora dele só o R2 (ADR 0008).</summary>
public sealed class ArmazenamentoPorAmbienteTests
{
    private sealed class Ambiente(string nome) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = nome;

        public string ApplicationName { get; set; } = "testes";

        public string ContentRootPath { get; set; } = "";

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class Integracoes(bool comR2) : IConfiguracaoDeIntegracoes
    {
        public IReadOnlyDictionary<string, string>? Obter(string chave) => !comR2 ? null : new Dictionary<string, string>
        {
            ["serviceUrl"] = "https://conta.r2.cloudflarestorage.com",
            ["bucket"] = "imagens",
            ["urlPublica"] = "https://fotos.exemplo.test",
            ["accessKeyId"] = "chave",
            ["secretAccessKey"] = "segredo",
        };

        public Task RecarregarAsync(CancellationToken ct) => Task.CompletedTask;
    }

    private static ServiceProvider Montar(string ambiente, bool comR2)
    {
        var servicos = new ServiceCollection();
        servicos.AddSingleton<IConfiguracaoDeIntegracoes>(new Integracoes(comR2));
        servicos.AddArmazenamentoDeImagens(new ConfigurationBuilder().Build(), new Ambiente(ambiente));
        return servicos.BuildServiceProvider();
    }

    [Fact]
    public void Desenvolvimento_ignora_o_R2_cadastrado()
    {
        using var servicos = Montar(Environments.Development, comR2: true);

        var url = servicos.GetRequiredService<IArmazenamentoDeImagens>().UrlDe("emp/arq.jpg");

        Assert.DoesNotContain("fotos.exemplo.test", url, StringComparison.Ordinal);
        Assert.EndsWith("/imagens/emp/arq.jpg", url, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Producao_sem_R2_recusa_o_envio()
    {
        using var servicos = Montar(Environments.Production, comR2: false);
        var armazenamento = servicos.GetRequiredService<IArmazenamentoDeImagens>();

        await Assert.ThrowsAsync<RegraDeNegocioException>(() => armazenamento.SalvarAsync("emp/arq.jpg", [1], "image/jpeg", CancellationToken.None));
        Assert.Equal("", armazenamento.UrlDe("emp/arq.jpg"));
    }

    [Fact]
    public void Producao_com_R2_cadastrado_usa_o_R2()
    {
        using var servicos = Montar(Environments.Production, comR2: true);

        Assert.Equal("https://fotos.exemplo.test/emp/arq.jpg", servicos.GetRequiredService<IArmazenamentoDeImagens>().UrlDe("emp/arq.jpg"));
    }
}
