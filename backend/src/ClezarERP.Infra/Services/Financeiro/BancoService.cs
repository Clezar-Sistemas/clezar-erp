using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

public sealed class BancoService(ClezarDbContext db) : IBancoService
{
    private static readonly MapaDeListagem<Banco> Mapa = new MapaDeListagem<Banco>(b => b.Id)
        .Busca(b => b.Nome, b => b.Codigo)
        // Sem ordem pedida: pelo código, que é como se conhece o banco.
        .Ordenavel("codigo", b => b.Codigo, padrao: true)
        .Ordenavel("nome", b => b.Nome)
        .FiltroTexto("codigo", b => b.Codigo)
        .FiltroTexto("nome", b => b.Nome);

    public Task<PaginaDeResultado<BancoResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Bancos.AsNoTracking().ListarAsync(Mapa, parametros, b => new BancoResumoDto(b.Id, b.Codigo, b.Nome), ct);

    public Task<BancoDto?> ObterAsync(Guid id, CancellationToken ct) =>
        db.Bancos.AsNoTracking().Where(b => b.Id == id).Select(b => new BancoDto(b.Id, b.Codigo, b.Ispb, b.Nome)).SingleOrDefaultAsync(ct);
}
