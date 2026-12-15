using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Compras.Consultas;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Compras;

/// <summary>Consultas sobre as compras: por fornecedor e o resumo de um fornecedor. Só leitura.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/compras")]
public sealed class ConsultasDeComprasController(IConsultasDeComprasService consultas) : ControllerBase
{
    /// <summary>O que se comprou de cada fornecedor no período (padrão: do começo do mês até hoje).</summary>
    [HttpGet("por-fornecedor")]
    public async Task<ActionResult<ComprasPorFornecedorDto>> PorFornecedor([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct)
    {
        var resultado = await consultas.PorFornecedorAsync(de, ate, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }

    /// <summary>Quanto já se comprou do fornecedor (compras registradas).</summary>
    [HttpGet("fornecedor/{fornecedorId:guid}/resumo")]
    public async Task<ResumoDoFornecedorDto> ResumoDoFornecedor(Guid fornecedorId, CancellationToken ct) =>
        await consultas.ResumoDoFornecedorAsync(fornecedorId, ct);
}
