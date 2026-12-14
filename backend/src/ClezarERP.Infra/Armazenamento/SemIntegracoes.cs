using ClezarERP.Application.Plataforma.Integracoes;

namespace ClezarERP.Infra.Armazenamento;

/// <summary>Usado no desenvolvimento: o R2 cadastrado na Administração é ignorado, para nada subir à nuvem (ADR 0008).</summary>
public sealed class SemIntegracoes : IConfiguracaoDeIntegracoes
{
    public IReadOnlyDictionary<string, string>? Obter(string chave) => null;

    public Task RecarregarAsync(CancellationToken ct) => Task.CompletedTask;
}
