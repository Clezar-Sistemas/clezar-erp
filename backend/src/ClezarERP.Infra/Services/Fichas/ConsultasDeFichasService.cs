using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>
/// Só leitura das fichas: a lista (com busca pelo número, filtros e prazo de acerto), os totais e o que cada revendedor tem em aberto.
/// Quem grava (envio, acerto, cancelamento) é o <see cref="FichaService"/>.
/// </summary>
public sealed class ConsultasDeFichasService(ClezarDbContext db, TimeProvider relogio) : IConsultasDeFichasService
{
    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    private static MapaDeListagem<Ficha> CriarMapa(DateOnly hoje) => new MapaDeListagem<Ficha>(f => f.Id)
        .Busca(f => f.Revendedor.Nome)
        .Ordenavel("envio", f => f.DataDeEnvio, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("numero", f => f.Numero)
        .Ordenavel("revendedor", f => f.Revendedor.Nome)
        .Ordenavel("prazo", f => f.PrazoDeAcerto)
        .Ordenavel("status", f => f.Status)
        .FiltroIgual("status", f => f.Status, texto => (Enum.TryParse<StatusDaFicha>(texto, true, out var status), status))
        .FiltroIgual("revendedorId", f => f.RevendedorId, texto => (Guid.TryParse(texto, out var id), id))
        .Filtro("situacao", texto => texto.Trim().ToLowerInvariant() switch
        {
            "atrasada" => f => (f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial) && f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje,
            _ => throw new ListagemInvalidaException("filtro.situacao", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo."),
        })
        .Filtro("envio", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("envio", texto);
            return f => (de == null || f.DataDeEnvio >= de) && (ate == null || f.DataDeEnvio <= ate);
        })
        .Filtro("prazo", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("prazo", texto);
            return f => f.PrazoDeAcerto != null && (de == null || f.PrazoDeAcerto >= de) && (ate == null || f.PrazoDeAcerto <= ate);
        });

    public async Task<PaginaDeResultado<FichaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Fichas.AsNoTracking(), parametros, TipoDeNumeracao.Ficha, ct);
        var pagina = await origem.ListarAsync(
            CriarMapa(hoje),
            ajustados,
            f => new FichaResumoDto(
                f.Id,
                f.Numero,
                "",
                f.DataDeEnvio,
                f.PrazoDeAcerto,
                f.RevendedorId,
                f.Revendedor.Nome,
                f.Status,
                (f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial) && f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje,
                f.Itens.Sum(i => i.Enviada),
                f.Status == StatusDaFicha.Cancelada ? 0 : f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida),
                f.Status == StatusDaFicha.Cancelada ? 0m : f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario)),
            ct);

        return new PaginaDeResultado<FichaResumoDto>([.. pagina.Itens.Select(f => f with { Referencia = ApresentacaoDaFicha.Referenciar(f.Numero) })], pagina.Total);
    }

    public async Task<TotaisDeFichasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Fichas.AsNoTracking(), parametros, TipoDeNumeracao.Ficha, ct);
        var emAberto = origem.Filtrar(CriarMapa(hoje), ajustados).Where(f => f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial);

        return new TotaisDeFichasDto(
            await emAberto.CountAsync(ct),
            await emAberto.CountAsync(f => f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje, ct),
            await emAberto.SumAsync(f => (int?)f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida), ct) ?? 0,
            await emAberto.SumAsync(f => (decimal?)f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario), ct) ?? 0m);
    }

    public async Task<IReadOnlyList<LinhaDeRevendedorDto>> EmAbertoPorRevendedorAsync(CancellationToken ct)
    {
        var hoje = Hoje;
        var agrupadas = await db.Fichas.AsNoTracking()
            .Where(f => f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial)
            .GroupBy(f => new { f.RevendedorId, f.Revendedor.Nome })
            .Select(g => new
            {
                g.Key.RevendedorId,
                g.Key.Nome,
                Fichas = g.Count(),
                Atrasadas = g.Count(f => f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje),
                Pecas = g.Sum(f => f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida)),
                Valor = g.Sum(f => f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario)),
                MaisAntiga = g.Min(f => f.DataDeEnvio),
            })
            .ToListAsync(ct);

        return [.. agrupadas
            .OrderByDescending(l => l.Valor)
            .ThenBy(l => l.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(l => new LinhaDeRevendedorDto(l.RevendedorId, l.Nome, l.Fichas, l.Atrasadas, l.Pecas, l.Valor, l.MaisAntiga))];
    }
}
