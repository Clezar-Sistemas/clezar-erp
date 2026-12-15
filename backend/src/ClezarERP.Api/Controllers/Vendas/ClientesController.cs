using ClezarERP.Application.Pessoas.Clientes;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Vendas;

[Route("api/vendas/clientes")]
[Route("api/encomendas/clientes")]
[Route("api/financeiro/clientes")]
public sealed class ClientesController(IClienteService clientes) : PessoasController<ClienteDto, ClienteResumoDto, ClienteRequest>(clientes)
{
    protected override string Singular => "cliente";
}
