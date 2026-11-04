using System.Linq.Expressions;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;

namespace ClezarERP.Infra.Services.Pessoas;

public sealed class ClienteService(ClezarDbContext db) : PessoaService<Cliente, ClienteDto, ClienteResumoDto, ClienteRequest>(db), IClienteService
{
    // Cliente é o único que lista, sem ordem pedida, pelo que mudou por último (os outros cadastros, em ordem alfabética).
    protected override bool OrdemPadraoPorData => true;

    protected override Expression<Func<Cliente, ClienteResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo);

    protected override ClienteDto Mapear(Cliente c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
