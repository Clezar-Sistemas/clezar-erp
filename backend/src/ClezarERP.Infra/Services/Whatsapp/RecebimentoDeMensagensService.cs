using System.Security.Cryptography;
using System.Text.Json;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Worker;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>Grava na conversa o que passou pelo número (ADR 0019) e avisa as telas ligadas.</summary>
public sealed class RecebimentoDeMensagensService(
    ClezarDbContext db,
    IArmazenamentoDeImagens armazenamento,
    IPublicadorDeEventosDeWhatsapp publicador) : IRecebimentoDeMensagensService
{
    public const int TamanhoMaximoDaFoto = 5 * 1024 * 1024;

    private const int TamanhoMaximoDaFotoDoPerfil = 1024 * 1024;

    private const int Tentativas = 3;

    public async Task<ResultadoDoEvento> ReceberAsync(MensagemDoWorkerRequest mensagem, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(mensagem);

        if (!await db.NumerosDeWhatsapp.AnyAsync(n => n.Id == mensagem.NumeroId, ct))
        {
            return new ResultadoDoEvento(false, NaoEncontrado: true);
        }

        var telefone = mensagem.Telefone ?? string.Empty;
        if (telefone.Length is < 8 or > 20 || !telefone.All(char.IsAsciiDigit)
            || string.IsNullOrWhiteSpace(mensagem.IdNoWhatsapp) || mensagem.IdNoWhatsapp.Length > MensagemDaConversa.TamanhoMaximoDoId)
        {
            return new ResultadoDoEvento(false, Erro: "A mensagem veio sem identificação ou sem telefone.");
        }

        if (await JaGravadaAsync(mensagem, ct))
        {
            return new ResultadoDoEvento(true);
        }

        var tipo = mensagem.Tipo switch { "texto" => TipoDeConteudo.Texto, "foto" => TipoDeConteudo.Foto, _ => TipoDeConteudo.Outro };
        var chave = tipo == TipoDeConteudo.Foto ? await GuardarFotoAsync(mensagem, ct) : null;

        // Duas mensagens ao mesmo tempo podem disputar a mesma conversa (criação ou contador): tenta de novo com o que ficou no banco.
        ConversaDeWhatsapp conversa;
        for (var tentativa = 1; ; tentativa++)
        {
            try
            {
                conversa = await GravarAsync(mensagem, TelefoneDeWhatsapp.Canonico(telefone), tipo, chave, ct);
                break;
            }
            catch (DbUpdateException ex) when (tentativa < Tentativas
                && (ex is DbUpdateConcurrencyException || ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation }))
            {
                db.ChangeTracker.Clear();
                if (await JaGravadaAsync(mensagem, ct))
                {
                    if (chave is not null)
                    {
                        await armazenamento.ExcluirAsync(chave, ct);
                    }

                    return new ResultadoDoEvento(true);
                }
            }
        }

        // Fora do laço acima: um problema com a foto de perfil não pode parecer mensagem repetida.
        await AtualizarFotoDoPerfilAsync(conversa, mensagem.FotoDoPerfilBase64, ct);
        publicador.Publicar(mensagem.EmpresaId, EventoDaConversa(mensagem.NumeroId, conversa.Id));
        return new ResultadoDoEvento(true);
    }

    internal static EventoDeWhatsapp EventoDaConversa(Guid numeroId, Guid conversaId) =>
        new("conversa", numeroId, JsonSerializer.Serialize(new { conversaId }, JsonSerializerOptions.Web));

    private Task<bool> JaGravadaAsync(MensagemDoWorkerRequest m, CancellationToken ct) =>
        db.MensagensDasConversas.AnyAsync(x => x.NumeroId == m.NumeroId && x.IdNoWhatsapp == m.IdNoWhatsapp, ct);

    /// <summary>Foto grande demais ou que não é imagem fica de fora: o balão avisa para ver no celular.</summary>
    private async Task<string?> GuardarFotoAsync(MensagemDoWorkerRequest mensagem, CancellationToken ct)
    {
        if (!ImagemEmBase64.TentarLer(mensagem.FotoBase64, TamanhoMaximoDaFoto, out var conteudo, out var tipo, out var extensao))
        {
            return null;
        }

        var chave = $"{db.EmpresaAtual}/{Guid.NewGuid():N}.{extensao}";
        await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
        return chave;
    }

    /// <summary>Guarda só a foto atual: a mesma foto não é regravada e a anterior é apagada.</summary>
    private async Task AtualizarFotoDoPerfilAsync(ConversaDeWhatsapp conversa, string? base64, CancellationToken ct)
    {
        if (!ImagemEmBase64.TentarLer(base64, TamanhoMaximoDaFotoDoPerfil, out var conteudo, out var tipo, out var extensao))
        {
            return;
        }

        var resumo = Convert.ToHexStringLower(SHA256.HashData(conteudo))[..16];
        var chave = $"{db.EmpresaAtual}/{conversa.Id:N}{resumo}.{extensao}";
        var anterior = conversa.FotoDoPerfilChave;
        if (anterior == chave)
        {
            return;
        }

        await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
        conversa.FotoDoPerfilChave = chave;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Chegou outra mensagem no mesmo instante: relê e grava só a foto.
            await db.Entry(conversa).ReloadAsync(ct);
            anterior = conversa.FotoDoPerfilChave;
            conversa.FotoDoPerfilChave = chave;
            await db.SaveChangesAsync(ct);
        }

        if (anterior is not null && anterior != chave)
        {
            await armazenamento.ExcluirAsync(anterior, ct);
        }
    }

    private async Task<ConversaDeWhatsapp> GravarAsync(MensagemDoWorkerRequest m, string telefone, TipoDeConteudo tipo, string? chave, CancellationToken ct)
    {
        var conversa = await db.ConversasDeWhatsapp.FirstOrDefaultAsync(c => c.NumeroId == m.NumeroId && c.Telefone == telefone, ct);
        if (conversa is null)
        {
            conversa = new ConversaDeWhatsapp { NumeroId = m.NumeroId, Telefone = telefone };
            db.ConversasDeWhatsapp.Add(conversa);
        }

        var texto = Cortar(m.Texto?.Trim() ?? string.Empty, MensagemDaConversa.TamanhoMaximoDoTexto);
        var em = m.Em.UtcDateTime;
        db.MensagensDasConversas.Add(new MensagemDaConversa
        {
            ConversaId = conversa.Id,
            Conversa = conversa,
            NumeroId = m.NumeroId,
            IdNoWhatsapp = m.IdNoWhatsapp,
            Direcao = m.DeMim ? DirecaoDaMensagem.Enviada : DirecaoDaMensagem.Recebida,
            Tipo = tipo,
            Texto = texto,
            FotoChave = chave,
            Em = em,
        });

        if (!m.DeMim && !string.IsNullOrWhiteSpace(m.Nome))
        {
            conversa.Nome = Cortar(m.Nome.Trim(), ConversaDeWhatsapp.TamanhoMaximoDoNome);
        }

        // Quem respondeu (pelo ERP ou pelo celular) leu o que veio antes.
        conversa.NaoLidas = m.DeMim ? 0 : conversa.NaoLidas + 1;
        if (em >= conversa.UltimaMensagemEm)
        {
            conversa.UltimaMensagemEm = em;
            conversa.Previa = Cortar(texto.Length > 0 ? texto : tipo == TipoDeConteudo.Foto ? "Foto" : "Mensagem", ConversaDeWhatsapp.TamanhoMaximoDaPrevia);
        }

        await db.SaveChangesAsync(ct);
        return conversa;
    }

    private static string Cortar(string texto, int maximo) => texto.Length > maximo ? texto[..maximo] : texto;
}
