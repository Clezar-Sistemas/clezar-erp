using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Vendas.Configuracao;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Vendas;

/// <summary>As escolhas da empresa para vender (venda sem estoque, alerta de encomenda, mensagens de WhatsApp).</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/vendas/configuracao")]
public sealed class ConfiguracaoDeVendasController(IConfiguracaoDeVendasService configuracao) : ControllerBase
{
    [HttpGet]
    public async Task<ConfiguracaoDeVendasDto> Obter(CancellationToken ct) => await configuracao.ObterAsync(ct);

    [HttpPut]
    public async Task<ActionResult<ConfiguracaoDeVendasDto>> Salvar(ConfiguracaoDeVendasRequest dados, CancellationToken ct)
    {
        var resultado = await configuracao.SalvarAsync(dados, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        if (resultado.Conflito)
        {
            return Problem(statusCode: StatusCodes.Status409Conflict, title: "A configuração mudou enquanto você mexia nela. Abra de novo e tente outra vez.");
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
