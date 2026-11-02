using System.Linq.Expressions;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;

namespace ClezarERP.Infra.Services.Pessoas;

public sealed class RevendedorService(ClezarDbContext db) : PessoaService<Revendedor, RevendedorDto, RevendedorResumoDto, RevendedorRequest>(db), IRevendedorService
{
    protected override Expression<Func<Revendedor, RevendedorResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo);

    protected override RevendedorDto Mapear(Revendedor c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
