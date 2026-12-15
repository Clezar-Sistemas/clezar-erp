using ClezarERP.Application.Pessoas.Revendedores;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Fichas;

[Route("api/fichas/revendedores")]
[Route("api/financeiro/revendedores")]
public sealed class RevendedoresController(IRevendedorService revendedores) : PessoasController<RevendedorDto, RevendedorResumoDto, RevendedorRequest>(revendedores)
{
    protected override string Singular => "revendedor";
}
