using ClezarERP.Application.Pessoas.Fornecedores;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Compras;

[Route("api/compras/fornecedores")]
[Route("api/financeiro/fornecedores")]
public sealed class FornecedoresController(IFornecedorService fornecedores) : PessoasController<FornecedorDto, FornecedorResumoDto, FornecedorRequest>(fornecedores)
{
    protected override string Singular => "fornecedor";
}
