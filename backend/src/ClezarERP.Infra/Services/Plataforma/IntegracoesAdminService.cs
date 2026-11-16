using System.Text.Json;
using ClezarERP.Application.Plataforma.Integracoes;
using ClezarERP.Domain.Entities.Plataforma;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Plataforma;

public sealed class IntegracoesAdminService(
    ClezarDbContext db,
    ICatalogoDeIntegracoes catalogo,
    IProtetorDeSegredos protetor,
    IConfiguracaoDeIntegracoes configuracao) : IIntegracoesAdminService
{
    public async Task<IReadOnlyList<IntegracaoDto>> ListarAsync(CancellationToken ct)
    {
        var salvas = await db.Integracoes.AsNoTracking().ToDictionaryAsync(i => i.Chave, ct);
        return [.. catalogo.Todos.Select(p => Mapear(p, salvas.GetValueOrDefault(p.Chave)))];
    }

    public async Task<ResultadoIntegracao> ObterAsync(string chave, CancellationToken ct)
    {
        if (catalogo.Buscar(chave) is not { } provedor)
        {
            return ResultadoIntegracao.Erro(FalhaIntegracao.NaoEncontrada);
        }

        var salva = await db.Integracoes.AsNoTracking().SingleOrDefaultAsync(i => i.Chave == chave, ct);
        return ResultadoIntegracao.Ok(Mapear(provedor, salva));
    }

    public async Task<ResultadoIntegracao> SalvarAsync(string chave, bool ativo, IReadOnlyDictionary<string, string?> valores, uint? versao, CancellationToken ct)
    {
        if (catalogo.Buscar(chave) is not { } provedor)
        {
            return ResultadoIntegracao.Erro(FalhaIntegracao.NaoEncontrada);
        }

        var desconhecidos = valores.Keys.Where(k => provedor.Campos.All(c => c.Chave != k)).ToArray();
        if (desconhecidos.Length > 0)
        {
            return ResultadoIntegracao.Erro(FalhaIntegracao.CampoDesconhecido, desconhecidos);
        }

        var integracao = await db.Integracoes.SingleOrDefaultAsync(i => i.Chave == chave, ct);
        var atuais = Ler(integracao);
        var novos = new Dictionary<string, string>();
        foreach (var campo in provedor.Campos)
        {
            valores.TryGetValue(campo.Chave, out var informado);
            if (campo.Segredo && string.IsNullOrEmpty(informado))
            {
                // Segredo em branco: mantém o que já estava salvo.
                if (atuais.TryGetValue(campo.Chave, out var antigo))
                {
                    novos[campo.Chave] = antigo;
                }
            }
            else if (!string.IsNullOrWhiteSpace(informado))
            {
                novos[campo.Chave] = campo.Segredo ? protetor.Proteger(informado.Trim()) : informado.Trim();
            }
        }

        var faltando = provedor.Campos.Where(c => c.Obrigatorio && !novos.ContainsKey(c.Chave)).Select(c => c.Chave).ToArray();
        if (ativo && faltando.Length > 0)
        {
            return ResultadoIntegracao.Erro(FalhaIntegracao.CamposObrigatorios, faltando);
        }

        if (integracao is null)
        {
            integracao = new Integracao { Chave = chave };
            db.Integracoes.Add(integracao);
        }
        else if (versao is { } esperada)
        {
            db.Entry(integracao).Property(i => i.Version).OriginalValue = esperada;
        }

        integracao.Ativa = ativo;
        integracao.ValoresJson = JsonSerializer.Serialize(novos);
        await db.SaveChangesAsync(ct);
        await configuracao.RecarregarAsync(ct);
        return ResultadoIntegracao.Ok(Mapear(provedor, integracao));
    }

    private IntegracaoDto Mapear(ProvedorDeIntegracao provedor, Integracao? salva)
    {
        var valores = Ler(salva);
        var campos = provedor.Campos.Select(c =>
        {
            var preenchido = valores.TryGetValue(c.Chave, out var valor) && (!c.Segredo || protetor.Revelar(valor) is not null);
            // Segredo nunca volta para a tela: só se diz que está preenchido.
            return new CampoDaIntegracaoDto(c.Chave, c.Rotulo, c.Segredo, c.Obrigatorio, c.Ajuda, c.Segredo || !preenchido ? null : valor, preenchido);
        }).ToList();
        var configurada = campos.Where(c => c.Obrigatorio).All(c => c.Preenchido);
        return new IntegracaoDto(provedor.Chave, provedor.Nome, provedor.Grupo, provedor.Descricao, salva?.Ativa ?? false, configurada, campos, salva?.Version ?? 0);
    }

    private static Dictionary<string, string> Ler(Integracao? integracao) =>
        integracao is null ? [] : JsonSerializer.Deserialize<Dictionary<string, string>>(integracao.ValoresJson) ?? [];
}
