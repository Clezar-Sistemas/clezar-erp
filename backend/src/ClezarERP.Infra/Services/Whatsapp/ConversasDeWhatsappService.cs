using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Whatsapp.Conversas;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Mensagens;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>A caixa de entrada (ADR 0019): consultar as conversas, responder pela fila e ligar o contato a um cliente.</summary>
public sealed class ConversasDeWhatsappService(
    ClezarDbContext db,
    ITenantContext tenant,
    IFilaDeWhatsappService fila,
    IArmazenamentoDeImagens armazenamento,
    IPublicadorDeEventosDeWhatsapp publicador) : IConversasDeWhatsappService
{
    private const int LimiteDeConversas = 200;

    private const int LimiteDeBaloes = 200;

    private Guid EmpresaId => tenant.EmpresaId ?? throw new InvalidOperationException("Sem empresa na sessão.");

    public async Task<IReadOnlyList<ConversaDto>> ListarAsync(string? busca, CancellationToken ct)
    {
        var consulta = db.ConversasDeWhatsapp.AsNoTracking().Include(c => c.Numero).Include(c => c.Cliente).AsQueryable();
        var termo = busca?.Trim();
        if (!string.IsNullOrEmpty(termo))
        {
            var padrao = $"%{termo}%";
            var digitos = new string(termo.Where(char.IsAsciiDigit).ToArray());
            consulta = consulta.Where(c =>
                (c.Nome != null && EF.Functions.ILike(c.Nome, padrao))
                || (c.Cliente != null && EF.Functions.ILike(c.Cliente.Nome, padrao))
                || (digitos != "" && c.Telefone.Contains(digitos)));
        }

        var conversas = await consulta.OrderByDescending(c => c.UltimaMensagemEm).Take(LimiteDeConversas).ToListAsync(ct);
        return await MapearAsync(conversas, ct);
    }

    public async Task<ResultadoDeConversa<IReadOnlyList<BalaoDaConversaDto>>> MensagensAsync(Guid conversaId, CancellationToken ct)
    {
        var conversa = await db.ConversasDeWhatsapp.AsNoTracking().FirstOrDefaultAsync(c => c.Id == conversaId, ct);
        if (conversa is null)
        {
            return new(null, NaoEncontrado: true);
        }

        var gravadas = await db.MensagensDasConversas.AsNoTracking()
            .Where(m => m.ConversaId == conversaId)
            .OrderByDescending(m => m.Em).ThenByDescending(m => m.CriadoEm)
            .Take(LimiteDeBaloes)
            .ToListAsync(ct);

        // O que foi enviado aparece pelo aviso do WhatsApp; da fila entra só o que ainda não saiu.
        var destinos = TelefoneDeWhatsapp.Variantes(conversa.Telefone).ToList();
        var naFila = await db.MensagensDeWhatsapp.AsNoTracking()
            .Where(m => m.NumeroId == conversa.NumeroId && m.Status != StatusDaMensagem.Enviada && destinos.Contains(m.Destino))
            .OrderByDescending(m => m.CriadoEm)
            .Take(LimiteDeBaloes)
            .ToListAsync(ct);

        return new(gravadas.Select(Balao).Concat(naFila.Select(Balao)).OrderBy(b => b.Em).ToList());
    }

    public async Task<ResultadoDeConversa<BalaoDaConversaDto>> ResponderAsync(Guid conversaId, RespostaNaConversaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var conversa = await db.ConversasDeWhatsapp.AsNoTracking().FirstOrDefaultAsync(c => c.Id == conversaId, ct);
        if (conversa is null)
        {
            return new(null, NaoEncontrado: true);
        }

        // A fila completa o 55 em telefones de 10 ou 11 dígitos: um número de fora do Brasil iria para a pessoa errada.
        if (!conversa.Telefone.StartsWith("55", StringComparison.Ordinal) || conversa.Telefone.Length is not (12 or 13))
        {
            return new(null, "texto", "Por aqui só dá para responder números do Brasil. Responda pelo celular.");
        }

        string? chave = null;
        if (dados.FotoBase64 is not null)
        {
            if (!ImagemEmBase64.TentarLer(dados.FotoBase64, RecebimentoDeMensagensService.TamanhoMaximoDaFoto, out var conteudo, out var tipo, out var extensao))
            {
                return new(null, "foto", "A foto precisa ser JPEG, PNG ou WebP, com até 5 MB.");
            }

            chave = $"{EmpresaId}/{Guid.NewGuid():N}.{extensao}";
            await armazenamento.SalvarAsync(chave, conteudo, tipo, ct);
        }

        IReadOnlyList<string> fotos = chave is null ? [] : [armazenamento.UrlDe(chave)];
        var resultado = await fila.EnfileirarAsync(new MensagemDeWhatsappRequest(conversa.NumeroId, conversa.Telefone, dados.Texto ?? string.Empty, fotos), ct);
        if (!resultado.Sucesso)
        {
            if (chave is not null)
            {
                await armazenamento.ExcluirAsync(chave, ct);
            }

            return new(null, resultado.Campo, resultado.Mensagem, resultado.NaoEncontrado);
        }

        var gravada = await db.MensagensDeWhatsapp.AsNoTracking().FirstAsync(m => m.Id == resultado.Valor!.Id, ct);
        return new(Balao(gravada));
    }

    public Task<ResultadoDeConversa<ConversaDto>> MarcarLidaAsync(Guid conversaId, CancellationToken ct) =>
        AlterarAsync(conversaId, c => c.NaoLidas = 0, ct);

    public async Task<ResultadoDeConversa<ConversaDto>> VincularClienteAsync(Guid conversaId, ClienteDaConversaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.ClienteId is { } clienteId && !await db.Clientes.AnyAsync(c => c.Id == clienteId, ct))
        {
            return new(null, "clienteId", "Esse cliente não existe.");
        }

        return await AlterarAsync(conversaId, c => c.ClienteId = dados.ClienteId, ct);
    }

    private async Task<ResultadoDeConversa<ConversaDto>> AlterarAsync(Guid conversaId, Action<ConversaDeWhatsapp> alterar, CancellationToken ct)
    {
        var conversa = await db.ConversasDeWhatsapp.FirstOrDefaultAsync(c => c.Id == conversaId, ct);
        if (conversa is null)
        {
            return new(null, NaoEncontrado: true);
        }

        alterar(conversa);
        if (db.ChangeTracker.HasChanges())
        {
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                // Chegou mensagem no mesmo instante: relê e aplica de novo.
                await db.Entry(conversa).ReloadAsync(ct);
                alterar(conversa);
                await db.SaveChangesAsync(ct);
            }

            publicador.Publicar(EmpresaId, RecebimentoDeMensagensService.EventoDaConversa(conversa.NumeroId, conversa.Id));
        }

        var atual = await db.ConversasDeWhatsapp.AsNoTracking().Include(c => c.Numero).Include(c => c.Cliente).FirstAsync(c => c.Id == conversaId, ct);
        return new((await MapearAsync([atual], ct))[0]);
    }

    /// <summary>Sem cliente escolhido à mão, acha pelo telefone (uma consulta só para a lista inteira).</summary>
    private async Task<IReadOnlyList<ConversaDto>> MapearAsync(IReadOnlyList<ConversaDeWhatsapp> conversas, CancellationToken ct)
    {
        var telefones = conversas.Where(c => c.ClienteId is null).SelectMany(c => TelefoneDeWhatsapp.Variantes(c.Telefone)).Distinct().ToList();
        var clientes = telefones.Count == 0
            ? []
            : await db.Clientes.AsNoTracking()
                .Where(c => c.Ativo && c.Telefone != null && telefones.Contains(c.Telefone))
                .OrderBy(c => c.CriadoEm)
                .Select(c => new { c.Id, c.Nome, c.Telefone })
                .ToListAsync(ct);

        return conversas.Select(c =>
        {
            var formas = c.ClienteId is null ? TelefoneDeWhatsapp.Variantes(c.Telefone) : [];
            var achado = clientes.FirstOrDefault(x => formas.Contains(x.Telefone!));
            return new ConversaDto(
                c.Id, c.NumeroId, c.Numero?.Apelido ?? string.Empty, c.Telefone, c.Nome,
                c.ClienteId ?? achado?.Id, c.Cliente?.Nome ?? achado?.Nome,
                c.Previa, c.UltimaMensagemEm, c.NaoLidas);
        }).ToList();
    }

    private BalaoDaConversaDto Balao(MensagemDaConversa m) => new(
        m.Id, m.Direcao.ToString(), m.Tipo.ToString(), m.Texto,
        m.FotoChave is null ? null : armazenamento.UrlDe(m.FotoChave), m.Em,
        m.Direcao == DirecaoDaMensagem.Recebida ? "Recebida" : "Enviada", null);

    private static BalaoDaConversaDto Balao(MensagemDeWhatsapp m) => new(
        m.Id, nameof(DirecaoDaMensagem.Enviada), m.Fotos.Count > 0 ? nameof(TipoDeConteudo.Foto) : nameof(TipoDeConteudo.Texto), m.Texto,
        m.Fotos.Count > 0 ? m.Fotos[0] : null, m.CriadoEm, m.Status.ToString(), m.Erro);
}
