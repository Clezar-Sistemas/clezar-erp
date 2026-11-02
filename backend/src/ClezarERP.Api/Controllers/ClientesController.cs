using ClezarERP.Application.Pessoas.Clientes;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[Route("api/clientes")]
public sealed class ClientesController(IClienteService clientes) : PessoasController<ClienteDto, ClienteResumoDto, ClienteRequest>(clientes)
{
    protected override string Singular => "cliente";
}
