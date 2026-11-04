using System.Linq.Expressions;
using ClezarERP.Application.Estoque.Composicoes;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Estoque;

public sealed class ComposicaoService(ClezarDbContext db) : CadastroComNomeService<Composicao, ComposicaoDto, ComposicaoResumoDto, ComposicaoRequest>(db), IComposicaoService
{
    protected override Expression<Func<Composicao, ComposicaoResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Ativo);

    protected override ComposicaoDto Mapear(Composicao c) => new(c.Id, c.Nome, c.Ativo, c.Version);
}
