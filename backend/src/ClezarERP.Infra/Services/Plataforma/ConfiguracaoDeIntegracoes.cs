using System.Text.Json;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ClezarERP.Infra.Services.Plataforma;

/// <summary>
/// As integrações ativas e completas, decifradas e em memória. Carrega na primeira leitura e de novo a cada salvamento. Se o banco
/// não responder, vale a leitura anterior (ou nenhuma integração): quem consome cai no padrão do servidor.
/// </summary>
public sealed partial class ConfiguracaoDeIntegracoes(IServiceScopeFactory escopos, ICatalogoDeIntegracoes catalogo, IProtetorDeSegredos protetor, ILogger<ConfiguracaoDeIntegracoes> log) : IConfiguracaoDeIntegracoes
{
    private readonly object _trava = new();
    private IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>>? _ativas;

    public IReadOnlyDictionary<string, string>? Obter(string chave)
    {
        var ativas = _ativas;
        if (ativas is null)
        {
            lock (_trava)
            {
                _ativas ??= CarregarAsync(CancellationToken.None).GetAwaiter().GetResult();
                ativas = _ativas;
            }
        }

        return ativas.GetValueOrDefault(chave);
    }

    public async Task RecarregarAsync(CancellationToken ct) => _ativas = await CarregarAsync(ct);

    private async Task<IReadOnlyDictionary<string, IReadOnlyDictionary<string, string>>> CarregarAsync(CancellationToken ct)
    {
        try
        {
            using var escopo = escopos.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<ClezarDbContext>();
            var resultado = new Dictionary<string, IReadOnlyDictionary<string, string>>();
            foreach (var integracao in await db.Integracoes.AsNoTracking().Where(i => i.Ativa).ToListAsync(ct))
            {
                if (catalogo.Buscar(integracao.Chave) is not { } provedor)
                {
                    continue;
                }

                var gravados = JsonSerializer.Deserialize<Dictionary<string, string>>(integracao.ValoresJson) ?? [];
                var valores = new Dictionary<string, string>();
                foreach (var campo in provedor.Campos)
                {
                    if (gravados.TryGetValue(campo.Chave, out var valor) && (campo.Segredo ? protetor.Revelar(valor) : valor) is { } claro)
                    {
                        valores[campo.Chave] = claro;
                    }
                }

                if (provedor.Campos.Where(c => c.Obrigatorio).All(c => valores.ContainsKey(c.Chave)))
                {
                    resultado[integracao.Chave] = valores;
                }
            }

            return resultado;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            FalhaAoCarregar(log, ex);
            return _ativas ?? new Dictionary<string, IReadOnlyDictionary<string, string>>();
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Não foi possível carregar as integrações; valem as configurações do servidor.")]
    private static partial void FalhaAoCarregar(ILogger logger, Exception ex);
}
