using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.CargaInicial;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Traz do controle antigo o que está em aberto, por planilha: confere tudo e grava só se todas as linhas valem.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/carga-inicial")]
public sealed class CargaInicialController(ICargaInicialService cargas) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<ResultadoDaCargaDto>> Importar(CargaRequest dados, CancellationToken ct)
    {
        var resultado = await cargas.ImportarAsync(dados, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError("arquivo", resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
