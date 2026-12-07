using System.Linq.Expressions;
using ClezarERP.Application.Financeiro.Operadoras;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Financeiro;

public sealed class OperadoraService(ClezarDbContext db) : CadastroComNomeService<Operadora, OperadoraDto, OperadoraResumoDto, OperadoraRequest>(db), IOperadoraService
{
    protected override Expression<Func<Operadora, OperadoraResumoDto>> Resumir => o => new(o.Id, o.Nome, o.Ativo);

    protected override OperadoraDto Mapear(Operadora o) => new(o.Id, o.Nome, o.Ativo, o.Version);
}
