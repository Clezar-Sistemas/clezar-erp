using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Whatsapp.Conversas;
using ClezarERP.Application.Whatsapp.Gateway;
using ClezarERP.Application.Whatsapp.Mensagens;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Domain.Entities.Whatsapp;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Whatsapp;

/// <summary>A caixa de entrada (ADR 0019): consultar as conversas, responder pela fila e ligar o contato a um cliente ou revendedor.</summary>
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
        var consulta = db.ConversasDeWhatsapp.AsNoTracking().Include(c => c.Numero).Include(c => c.Cliente).Include(c => c.Revendedor).AsQueryable();
        var termo = busca?.Trim();
        if (!string.IsNullOrEmpty(termo))
        {
            var padrao = $"%{termo}%";
            var digitos = new string(termo.Where(char.IsAsciiDigit).ToArray());
            // O nome na tela pode vir do cadastro achado só pelo telefone: a busca também precisa achar por ele.
            var deClientes = await TelefonesPorNomeAsync(db.Clientes, padrao, ct);
            var deRevendedores = await TelefonesPorNomeAsync(db.Revendedores, padrao, ct);
            consulta = consulta.Where(c =>
                (c.Nome != null && EF.Functions.ILike(c.Nome, padrao))
                || (c.Cliente != null && EF.Functions.ILike(c.Cliente.Nome, padrao))
                || (c.Revendedor != null && EF.Functions.ILike(c.Revendedor.Nome, padrao))
                || (c.ClienteId == null && deClientes.Contains(c.Telefone))
                || (c.RevendedorId == null && deRevendedores.Contains(c.Telefone))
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

    public async Task<ResultadoDeConversa<ConversaDto>> VincularRevendedorAsync(Guid conversaId, RevendedorDaConversaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.RevendedorId is { } revendedorId && !await db.Revendedores.AnyAsync(r => r.Id == revendedorId, ct))
        {
            return new(null, "revendedorId", "Esse revendedor não existe.");
        }

        return await AlterarAsync(conversaId, c => c.RevendedorId = dados.RevendedorId, ct);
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

        var atual = await db.ConversasDeWhatsapp.AsNoTracking().Include(c => c.Numero).Include(c => c.Cliente).Include(c => c.Revendedor).FirstAsync(c => c.Id == conversaId, ct);
        return new((await MapearAsync([atual], ct))[0]);
    }

    /// <summary>Sem cliente ou revendedor escolhido à mão, acha pelo telefone (uma consulta por cadastro para a lista inteira).</summary>
    private async Task<IReadOnlyList<ConversaDto>> MapearAsync(IReadOnlyList<ConversaDeWhatsapp> conversas, CancellationToken ct)
    {
        var clientes = await PorTelefoneAsync(db.Clientes, conversas.Where(c => c.ClienteId is null), ct);
        var revendedores = await PorTelefoneAsync(db.Revendedores, conversas.Where(c => c.RevendedorId is null), ct);

        return conversas.Select(c =>
        {
            var formas = TelefoneDeWhatsapp.Variantes(c.Telefone);
            var cliente = c.ClienteId is null ? clientes.FirstOrDefault(x => formas.Contains(x.Telefone)) : null;
            var revendedor = c.RevendedorId is null ? revendedores.FirstOrDefault(x => formas.Contains(x.Telefone)) : null;
            return new ConversaDto(
                c.Id, c.NumeroId, c.Numero?.Apelido ?? string.Empty, c.Telefone, c.Nome,
                c.ClienteId ?? cliente?.Id, c.Cliente?.Nome ?? cliente?.Nome,
                c.RevendedorId ?? revendedor?.Id, c.Revendedor?.Nome ?? revendedor?.Nome,
                c.Previa, c.UltimaMensagemEm, c.NaoLidas,
                c.FotoDoPerfilChave is null ? null : armazenamento.UrlDe(c.FotoDoPerfilChave));
        }).ToList();
    }

    /// <summary>Os telefones, na forma da conversa, de quem tem esse nome no cadastro.</summary>
    private static async Task<List<string>> TelefonesPorNomeAsync<TPessoa>(IQueryable<TPessoa> cadastro, string padrao, CancellationToken ct)
        where TPessoa : Pessoa
    {
        var telefones = await cadastro.AsNoTracking()
            .Where(p => p.Ativo && p.Telefone != null && EF.Functions.ILike(p.Nome, padrao))
            .Select(p => p.Telefone!)
            .ToListAsync(ct);

        return telefones.Select(TelefoneDeWhatsapp.DoCadastro).ToList();
    }

    private static async Task<IReadOnlyList<PessoaPorTelefone>> PorTelefoneAsync<TPessoa>(
        IQueryable<TPessoa> cadastro, IEnumerable<ConversaDeWhatsapp> conversas, CancellationToken ct)
        where TPessoa : Pessoa
    {
        var telefones = conversas.SelectMany(c => TelefoneDeWhatsapp.Variantes(c.Telefone)).Distinct().ToList();
        return telefones.Count == 0
            ? []
            : await cadastro.AsNoTracking()
                .Where(p => p.Ativo && p.Telefone != null && telefones.Contains(p.Telefone))
                .OrderBy(p => p.CriadoEm)
                .Select(p => new PessoaPorTelefone(p.Id, p.Nome, p.Telefone!))
                .ToListAsync(ct);
    }

    private sealed record PessoaPorTelefone(Guid Id, string Nome, string Telefone);

    private BalaoDaConversaDto Balao(MensagemDaConversa m) => new(
        m.Id, m.Direcao.ToString(), m.Tipo.ToString(), m.Texto,
        m.FotoChave is null ? null : armazenamento.UrlDe(m.FotoChave), m.Em,
        m.Direcao == DirecaoDaMensagem.Recebida ? "Recebida" : "Enviada", null);

    private static BalaoDaConversaDto Balao(MensagemDeWhatsapp m) => new(
        m.Id, nameof(DirecaoDaMensagem.Enviada), m.Fotos.Count > 0 ? nameof(TipoDeConteudo.Foto) : nameof(TipoDeConteudo.Texto), m.Texto,
        m.Fotos.Count > 0 ? m.Fotos[0] : null, m.CriadoEm, m.Status.ToString(), m.Erro);
}
