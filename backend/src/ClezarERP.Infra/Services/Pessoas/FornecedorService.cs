using System.Linq.Expressions;
using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;

namespace ClezarERP.Infra.Services.Pessoas;

public sealed class FornecedorService(ClezarDbContext db) : PessoaService<Fornecedor, FornecedorDto, FornecedorResumoDto, FornecedorRequest>(db), IFornecedorService
{
    protected override Expression<Func<Fornecedor, FornecedorResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo);

    protected override FornecedorDto Mapear(Fornecedor c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
