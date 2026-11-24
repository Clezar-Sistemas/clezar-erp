using System.Text.RegularExpressions;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Whatsapp.Mensagens;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>A fila de mensagens da empresa. Aqui só se enfileira e se consulta; quem envia, com a espera e o "digitando", é o worker (ADR 0018).</summary>
public sealed partial class FilaDeWhatsappService(ClezarDbContext db, IDespachanteDeWhatsapp despachante, IArmazenamentoDeImagens armazenamento, ITenantContext tenant) : IFilaDeWhatsappService
{
    private const int LimiteDaListagem = 200;

    public async Task<ResultadoDeMensagem> EnfileirarAsync(MensagemDeWhatsappRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var destino = NormalizarTelefone(dados.Destino);
        if (destino is null)
        {
            return new ResultadoDeMensagem(null, "destino", "O telefone não está completo. Informe o DDD e o número.");
        }

        var texto = dados.Texto?.Trim() ?? string.Empty;
        var fotos = dados.Fotos?.ToList() ?? [];
        if (texto.Length > MensagemDeWhatsapp.TamanhoMaximoDoTexto || (texto.Length == 0 && fotos.Count == 0))
        {
            return new ResultadoDeMensagem(null, "texto", $"Escreva a mensagem (até {MensagemDeWhatsapp.TamanhoMaximoDoTexto} letras) ou escolha ao menos uma foto.");
        }

        if (fotos.Count > MensagemDeWhatsapp.MaximoDeFotos)
        {
            return new ResultadoDeMensagem(null, "fotos", $"Uma mensagem leva no máximo {MensagemDeWhatsapp.MaximoDeFotos} fotos.");
        }

        if (!fotos.All(FotoDaEmpresa))
        {
            return new ResultadoDeMensagem(null, "fotos", "Só dá para enviar fotos dos produtos da empresa.");
        }

        if (!await db.NumerosDeWhatsapp.AnyAsync(n => n.Id == dados.NumeroId, ct))
        {
            return new ResultadoDeMensagem(null, NaoEncontrado: true);
        }

        var mensagem = new MensagemDeWhatsapp { NumeroId = dados.NumeroId, Destino = destino, Texto = texto, Fotos = fotos };
        db.MensagensDeWhatsapp.Add(mensagem);
        await db.SaveChangesAsync(ct);

        // Número conectado: a mensagem sai já. Desconectado: fica na fila até ele conectar.
        await despachante.DespacharAsync(dados.NumeroId, ct);
        var atual = await db.MensagensDeWhatsapp.AsNoTracking().FirstAsync(m => m.Id == mensagem.Id, ct);
        return new ResultadoDeMensagem(Mapear(atual));
    }

    public async Task<IReadOnlyList<MensagemDeWhatsappDto>> ListarAsync(Guid? numeroId, CancellationToken ct)
    {
        var consulta = db.MensagensDeWhatsapp.AsNoTracking();
        if (numeroId is { } id)
        {
            consulta = consulta.Where(m => m.NumeroId == id);
        }

        var mensagens = await consulta.OrderByDescending(m => m.CriadoEm).Take(LimiteDaListagem).ToListAsync(ct);
        return mensagens.Select(Mapear).ToList();
    }

    /// <summary>Telefone só com dígitos e DDI: 10 ou 11 dígitos ganham o 55; 12 ou 13 já precisam começar com 55.</summary>
    internal static string? NormalizarTelefone(string? entrada)
    {
        var digitos = new string((entrada ?? string.Empty).Where(char.IsAsciiDigit).ToArray());
        if (digitos.Length is 10 or 11)
        {
            return "55" + digitos;
        }

        return digitos.Length is 12 or 13 && digitos.StartsWith("55", StringComparison.Ordinal) ? digitos : null;
    }

    /// <summary>
    /// Foto de produto da empresa atual: o endereço tem de ser o que a API monta para um arquivo da empresa (<c>{empresa}/{32 letras}.{jpg|png|webp}</c>).
    /// Assim o worker nunca baixa um endereço qualquer, e uma empresa não manda foto de outra.
    /// </summary>
    private bool FotoDaEmpresa(string url)
    {
        var empresaId = tenant.EmpresaId ?? throw new InvalidOperationException("Sem empresa na sessão.");
        var prefixo = armazenamento.UrlDe($"{empresaId}/");
        return url.StartsWith(prefixo, StringComparison.Ordinal) && NomeDeFoto().IsMatch(url[prefixo.Length..]);
    }

    [GeneratedRegex(@"^[0-9a-f]{32}\.(jpg|jpeg|png|webp)$")]
    private static partial Regex NomeDeFoto();

    private static MensagemDeWhatsappDto Mapear(MensagemDeWhatsapp m) =>
        new(m.Id, m.NumeroId, m.Destino, m.Texto, m.Fotos.Count, m.Status.ToString(), m.Tentativas, m.EnviarApos, m.EnviadaEm, m.Erro);
}
