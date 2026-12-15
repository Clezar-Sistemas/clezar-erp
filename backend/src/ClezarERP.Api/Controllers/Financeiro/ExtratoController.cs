using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Extrato;
using ClezarERP.Application.Financeiro.Titulos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>Extrato das contas: lançamentos, saldos, transferências e ajustes.</summary>
[ApiController]
[Route("api/financeiro/extrato")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class ExtratoController(IExtratoService extrato) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<LancamentoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await extrato.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>O saldo de cada conta: saldo inicial mais os lançamentos.</summary>
    [HttpGet("saldos")]
    public async Task<IReadOnlyList<SaldoDaContaDto>> Saldos(CancellationToken ct) => await extrato.SaldosAsync(ct);

    [HttpPost("transferencias")]
    [Idempotente]
    public async Task<ActionResult<IReadOnlyList<LancamentoDto>>> Transferir(TransferenciaRequest dados, CancellationToken ct) =>
        Responder(await extrato.TransferirAsync(dados, ct));

    [HttpPost("ajustes")]
    [Idempotente]
    public async Task<ActionResult<LancamentoDto>> Ajustar(AjusteRequest dados, CancellationToken ct) =>
        Responder(await extrato.AjustarAsync(dados, ct));

    private ActionResult Responder<T>(ResultadoDeTitulo<T> resultado)
    {
        if (resultado.Falha is null)
        {
            return StatusCode(StatusCodes.Status201Created, resultado.Valor);
        }

        ModelState.AddModelError(resultado.Campo ?? "", resultado.Mensagem ?? "Dados inválidos.");
        return ValidationProblem(ModelState);
    }
}
