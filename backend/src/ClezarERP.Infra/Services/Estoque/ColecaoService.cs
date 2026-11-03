using System.Linq.Expressions;
using ClezarERP.Application.Estoque.Colecoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Estoque;

public sealed class ColecaoService(ClezarDbContext db) : CadastroComNomeService<Colecao, ColecaoDto, ColecaoResumoDto, ColecaoRequest>(db), IColecaoService
{
    protected override Expression<Func<Colecao, ColecaoResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Ativo);

    protected override ColecaoDto Mapear(Colecao c) => new(c.Id, c.Nome, c.Ativo, c.Version);
}
