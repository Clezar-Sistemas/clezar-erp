using System.Linq.Expressions;
using ClezarERP.Application.Estoque.Marcas;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Estoque;

public sealed class MarcaService(ClezarDbContext db) : CadastroComNomeService<Marca, MarcaDto, MarcaResumoDto, MarcaRequest>(db), IMarcaService
{
    protected override Expression<Func<Marca, MarcaResumoDto>> Resumir => m => new(m.Id, m.Nome, m.Ativo);

    protected override MarcaDto Mapear(Marca m) => new(m.Id, m.Nome, m.Ativo, m.Version);
}
