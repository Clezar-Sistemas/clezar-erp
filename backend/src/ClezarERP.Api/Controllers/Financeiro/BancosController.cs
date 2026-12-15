using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Api.Infraestrutura.Seguranca;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>A lista de bancos do Brasil (do Banco Central), igual para todas as empresas. Só leitura.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/financeiro/bancos")]
public sealed class BancosController(IBancoService bancos) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<BancoResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await bancos.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<BancoDto>> Obter(Guid id, CancellationToken ct) =>
        await bancos.ObterAsync(id, ct) is { } banco ? Ok(banco) : NotFound();
}
