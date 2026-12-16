using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Application.Financeiro.ContasRecorrentes;
using ClezarERP.Application.Financeiro.Titulos;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

[Route("api/financeiro/contas-recorrentes")]
public sealed class ContasRecorrentesController(IContaRecorrenteService servico) : CadastrosComNomeController<ContaRecorrenteDto, ContaRecorrenteResumoDto, ContaRecorrenteRequest>(servico)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma conta recorrente com este nome.";

    /// <summary>
    /// Gera as contas a pagar dos meses que ainda não saíram, das contas recorrentes ativas, até o mês <c>ate</c> (<c>aaaa-mm-dd</c>; vale
    /// o mês; padrão: o mês de hoje). Rodar de novo não duplica.
    /// </summary>
    [HttpPost("gerar")]
    [Idempotente]
    public async Task<ActionResult<GeracaoDeRecorrentesDto>> Gerar([FromQuery] DateOnly? ate, CancellationToken ct)
    {
        var resultado = await servico.GerarAsync(ate, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
