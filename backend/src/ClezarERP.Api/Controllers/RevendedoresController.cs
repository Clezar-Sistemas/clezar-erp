using ClezarERP.Application.Pessoas.Revendedores;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[Route("api/revendedores")]
public sealed class RevendedoresController(IRevendedorService revendedores) : PessoasController<RevendedorDto, RevendedorResumoDto, RevendedorRequest>(revendedores)
{
    protected override string Singular => "revendedor";
}
