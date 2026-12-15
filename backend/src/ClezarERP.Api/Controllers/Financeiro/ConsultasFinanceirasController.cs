using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Application.Financeiro.Titulos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>As consultas do Financeiro: fluxo de caixa projetado, agenda de recebimento do cartão e posição de uma pessoa.</summary>
[ApiController]
[Route("api/financeiro")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class ConsultasFinanceirasController(IConsultasFinanceirasService consultas) : ControllerBase
{
    /// <summary>O que se espera receber e pagar dia a dia (<c>de</c> e <c>ate</c>, <c>aaaa-mm-dd</c>; padrão: hoje até 30 dias) e o saldo projetado.</summary>
    [HttpGet("fluxo-de-caixa")]
    public async Task<ActionResult<FluxoDeCaixaDto>> FluxoDeCaixa([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct) =>
        Responder(await consultas.FluxoDeCaixaAsync(de, ate, ct));

    /// <summary>O que cai do cartão em cada dia, por meio de pagamento: bruto, taxa e líquido previsto.</summary>
    [HttpGet("agenda-do-cartao")]
    public async Task<ActionResult<AgendaDoCartaoDto>> AgendaDoCartao([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct) =>
        Responder(await consultas.AgendaDoCartaoAsync(de, ate, ct));

    /// <summary>O resultado do período pelo caixa: o que entrou e saiu por categoria (padrão: do começo do mês até hoje).</summary>
    [HttpGet("resultado-por-categoria")]
    public async Task<ActionResult<ResultadoPorCategoriaDto>> ResultadoPorCategoria([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct) =>
        Responder(await consultas.ResultadoPorCategoriaAsync(de, ate, ct));

    /// <summary>O que a pessoa (cliente, revendedor ou fornecedor) deve à empresa e o que a empresa deve a ela.</summary>
    [HttpGet("posicao/{pessoaId:guid}")]
    public async Task<PosicaoFinanceiraDto> Posicao(Guid pessoaId, CancellationToken ct) => await consultas.PosicaoDaPessoaAsync(pessoaId, ct);

    private ActionResult<T> Responder<T>(ResultadoDeTitulo<T> resultado)
    {
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
