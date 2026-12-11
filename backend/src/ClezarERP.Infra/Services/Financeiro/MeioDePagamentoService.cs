using System.Linq.Expressions;
using ClezarERP.Application.Financeiro.Meios;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// Meios de pagamento e suas taxas, gravados juntos: quem edita manda o meio inteiro. Taxa que já existia (mesma bandeira e
/// parcelas) é atualizada, a que não veio sai e a nova entra. Mexer só nas taxas também conta como alterar o meio, para duas
/// edições em paralelo não se sobreporem.
/// </summary>
public sealed class MeioDePagamentoService(ClezarDbContext db)
    : CadastroComNomeService<MeioDePagamento, MeioDePagamentoDto, MeioDePagamentoResumoDto, MeioDePagamentoRequest>(db), IMeioDePagamentoService
{
    /// <summary>Os meios que a tela oferece criar de uma vez: nome e tipo.</summary>
    private static readonly (string Nome, MetodoDePagamento Tipo)[] MeiosComuns =
    [
        ("Dinheiro", MetodoDePagamento.Dinheiro),
        ("PIX", MetodoDePagamento.Pix),
        ("Cartão de débito", MetodoDePagamento.CartaoDeDebito),
        ("Cartão de crédito", MetodoDePagamento.CartaoDeCredito),
    ];

    private static readonly MapaDeListagem<MeioDePagamento> MapaDeMeios = CriarMapaBase()
        .Ordenavel("tipo", m => m.Tipo)
        .FiltroIgual("tipo", m => m.Tipo, ConversoresDeFiltro.Enumeracao<MetodoDePagamento>);

    protected override MapaDeListagem<MeioDePagamento> Mapa => MapaDeMeios;

    protected override Expression<Func<MeioDePagamento, MeioDePagamentoResumoDto>> Resumir =>
        m => new(m.Id, m.Nome, m.Tipo, m.ContaBancaria != null ? m.ContaBancaria.Nome : null, m.AceitaParcelas, m.Ativo, m.QuemPagaATaxa, m.AguardaConciliacao);

    protected override MeioDePagamentoDto Mapear(MeioDePagamento m) => new(
        m.Id,
        m.Nome,
        m.Tipo,
        m.AceitaParcelas,
        m.QuemPagaATaxa,
        m.AguardaConciliacao,
        m.ContaBancariaId,
        m.ContaBancaria?.Nome,
        m.PrazoEmDiasUteis,
        m.Modo,
        m.OperadoraId,
        m.Operadora?.Nome,
        [.. m.Taxas.OrderBy(t => t.Parcelas).ThenBy(t => t.Bandeira).Select(t => new TaxaDeCartaoDto(t.Bandeira, t.Parcelas, t.TaxaPercentual))],
        m.Ativo,
        m.Version);

    protected override IQueryable<MeioDePagamento> ComDetalhes(IQueryable<MeioDePagamento> consulta) => consulta.Include(m => m.ContaBancaria).Include(m => m.Operadora).Include(m => m.Taxas);

    protected override void Aplicar(MeioDePagamento registro, MeioDePagamentoRequest dados)
    {
        registro.Tipo = dados.Tipo;
        registro.AceitaParcelas = dados.AceitaParcelas;
        registro.QuemPagaATaxa = dados.QuemPagaATaxa;
        registro.AguardaConciliacao = dados.AguardaConciliacao;
        registro.ContaBancariaId = dados.ContaBancariaId;
        registro.PrazoEmDiasUteis = dados.PrazoEmDiasUteis;
        registro.Modo = dados.Modo;
        registro.OperadoraId = dados.Tipo.EhCartao() ? dados.OperadoraId : null;

        var existentes = registro.Taxas.ToDictionary(t => (t.Bandeira, t.Parcelas));
        var enviadas = dados.Taxas.ToDictionary(t => (t.Bandeira, t.Parcelas));

        foreach (var removida in registro.Taxas.Where(t => !enviadas.ContainsKey((t.Bandeira, t.Parcelas))).ToList())
        {
            registro.Taxas.Remove(removida);
            Contexto.Remove(removida);
        }

        foreach (var (chave, taxa) in enviadas)
        {
            if (!existentes.TryGetValue(chave, out var atual))
            {
                atual = new TaxaDeCartao { Bandeira = taxa.Bandeira, Parcelas = taxa.Parcelas };
                registro.Taxas.Add(atual);

                // O id já nasce preenchido; sem o Add explícito, o EF tomaria a taxa nova, de um meio já rastreado, por existente.
                Contexto.Add(atual);
            }

            atual.TaxaPercentual = taxa.TaxaPercentual;
        }

        // Se só as taxas mudaram, o meio em si não mudou: marca como alterado para a versão e a data andarem.
        var entrada = Contexto.Entry(registro);
        if (entrada.State == EntityState.Unchanged)
        {
            entrada.Property(m => m.AtualizadoEm).IsModified = true;
        }
    }

    protected override async Task<bool> ReferenciasValidasAsync(MeioDePagamentoRequest dados, CancellationToken ct) =>
        // Carrega rastreado de propósito: o EF liga a conta ao meio, e a resposta já sai com o nome dela.
        (dados.ContaBancariaId is null || await Contexto.ContasBancarias.SingleOrDefaultAsync(c => c.Id == dados.ContaBancariaId, ct) is not null)
        && (dados.OperadoraId is null || await Contexto.Operadoras.SingleOrDefaultAsync(o => o.Id == dados.OperadoraId && o.Ativo, ct) is not null);

    public async Task<IReadOnlyList<MeioDePagamentoResumoDto>> CriarMeiosComunsAsync(CancellationToken ct)
    {
        var nomes = (await Contexto.MeiosDePagamento.Select(m => m.Nome.ToLower()).ToListAsync(ct)).ToHashSet();
        var criados = new List<MeioDePagamento>();

        foreach (var (nome, tipo) in MeiosComuns.Where(m => !nomes.Contains(m.Nome.ToLowerInvariant())))
        {
            var padrao = tipo.Padrao();
            criados.Add(new MeioDePagamento { Nome = nome, Tipo = tipo, AceitaParcelas = padrao.AceitaParcelas, AguardaConciliacao = padrao.AguardaConciliacao, PrazoEmDiasUteis = padrao.PrazoEmDiasUteis });
        }

        if (criados.Count == 0)
        {
            return [];
        }

        Contexto.MeiosDePagamento.AddRange(criados);
        try
        {
            await Contexto.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Dois cliques ao mesmo tempo: o índice único do nome decide, e o outro pedido já criou.
            return [];
        }

        return [.. criados.Select(m => new MeioDePagamentoResumoDto(m.Id, m.Nome, m.Tipo, null, m.AceitaParcelas, m.Ativo, m.QuemPagaATaxa, m.AguardaConciliacao))];
    }
}
