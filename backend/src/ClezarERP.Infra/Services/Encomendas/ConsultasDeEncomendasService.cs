using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>
/// Só leitura das encomendas: a lista (com busca pelo número, filtros e o alerta de prazo), os totais do que está em andamento e as
/// em andamento de um cliente. Quem grava (pedido, produção, entrega, cancelamento) é o <see cref="EncomendaService"/>.
/// </summary>
public sealed class ConsultasDeEncomendasService(ClezarDbContext db, IConfiguracaoDeVendasService configuracao, TimeProvider relogio) : IConsultasDeEncomendasService
{
    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    private static MapaDeListagem<Encomenda> CriarMapa(DateOnly hoje, DateOnly limiteDoAlerta) => new MapaDeListagem<Encomenda>(e => e.Id)
        .Busca(e => e.Cliente.Nome)
        .Ordenavel("previsao", e => e.PrevisaoDeEntrega, padrao: true)
        .Ordenavel("numero", e => e.Numero)
        .Ordenavel("pedido", e => e.DataDoPedido)
        .Ordenavel("cliente", e => e.Cliente.Nome)
        .Ordenavel("status", e => e.Status)
        .FiltroIgual("status", e => e.Status, texto => (Enum.TryParse<StatusDaEncomenda>(texto, true, out var status), status))
        .FiltroIgual("clienteId", e => e.ClienteId, texto => (Guid.TryParse(texto, out var id), id))
        .Filtro("prazo", texto => texto.Trim().ToLowerInvariant() switch
        {
            "atrasada" => e => (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega < hoje,
            "proxima" => e => (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega >= hoje && e.PrevisaoDeEntrega <= limiteDoAlerta,
            _ => throw new ListagemInvalidaException("filtro.prazo", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo."),
        })
        .Filtro("previsao", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("previsao", texto);
            return e => (de == null || e.PrevisaoDeEntrega >= de) && (ate == null || e.PrevisaoDeEntrega <= ate);
        });

    public async Task<PaginaDeResultado<EncomendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Encomendas.AsNoTracking(), parametros, TipoDeNumeracao.Encomenda, ct);
        var pagina = await origem.ListarAsync(
            CriarMapa(hoje, limite),
            ajustados,
            Resumo(hoje, limite),
            ct);

        return new PaginaDeResultado<EncomendaResumoDto>([.. pagina.Itens.Select(e => e with { Referencia = ApresentacaoDaEncomenda.Referenciar(e.Numero) })], pagina.Total);
    }

    public async Task<IReadOnlyList<EncomendaResumoDto>> EmAndamentoDoClienteAsync(Guid clienteId, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var encomendas = await db.Encomendas.AsNoTracking()
            .Where(e => e.ClienteId == clienteId
                && (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta))
            .OrderBy(e => e.PrevisaoDeEntrega)
            .Take(20)
            .Select(Resumo(hoje, limite))
            .ToListAsync(ct);

        return [.. encomendas.Select(e => e with { Referencia = ApresentacaoDaEncomenda.Referenciar(e.Numero) })];
    }

    private static Expression<Func<Encomenda, EncomendaResumoDto>> Resumo(DateOnly hoje, DateOnly limite) =>
        e => new EncomendaResumoDto(
            e.Id,
            e.Numero,
            "",
            e.DataDoPedido,
            e.PrevisaoDeEntrega,
            e.ClienteId,
            e.Cliente.Nome,
            e.Status,
            (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega < hoje ? SituacaoDoPrazo.Atrasada
                : (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega <= limite ? SituacaoDoPrazo.Proxima
                : SituacaoDoPrazo.NoPrazo,
            e.Itens.Sum(i => i.Solicitada),
            e.Itens.Sum(i => i.Fabricada),
            e.Itens.Sum(i => i.Entregue),
            e.Itens.Sum(i => i.Solicitada * i.PrecoUnitario),
            e.ProducaoIniciadaEm,
            e.HoraDeEntrega);

    public async Task<TotaisDeEncomendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Encomendas.AsNoTracking(), parametros, TipoDeNumeracao.Encomenda, ct);
        var emAndamento = origem.Filtrar(CriarMapa(hoje, limite), ajustados).Where(e => e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta);

        return new TotaisDeEncomendasDto(
            await emAndamento.CountAsync(ct),
            await emAndamento.CountAsync(e => e.PrevisaoDeEntrega < hoje, ct),
            await emAndamento.CountAsync(e => e.PrevisaoDeEntrega >= hoje && e.PrevisaoDeEntrega <= limite, ct),
            await emAndamento.SumAsync(e => (int?)e.Itens.Sum(i => i.Solicitada - i.Entregue), ct) ?? 0,
            await emAndamento.SumAsync(e => (decimal?)e.Itens.Sum(i => (i.Solicitada - i.Entregue) * i.PrecoUnitario), ct) ?? 0m);
    }
}
