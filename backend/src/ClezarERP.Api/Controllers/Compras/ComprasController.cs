using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Compras.Registros;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Compras;

/// <summary>Compras de fornecedor: listar, ver, registrar (gera as contas a pagar) e cancelar. Não há edição: cancela e refaz.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/compras")]
public sealed class ComprasController(ICompraService compras) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<CompraResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await compras.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Os totais do que a lista mostra (comprado e cancelado), com a mesma busca e os mesmos filtros dela.</summary>
    [HttpGet("totais")]
    public async Task<TotaisDeComprasDto> Totais([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await compras.TotaisAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CompraDto>> Obter(Guid id, CancellationToken ct) => Responder(await compras.ObterAsync(id, ct));

    /// <summary>Registra a compra e gera as contas a pagar dela, uma por parcela da condição de pagamento.</summary>
    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<CompraDto>> Registrar(CompraRequest dados, CancellationToken ct)
    {
        var resultado = await compras.RegistrarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Cancela a compra e as parcelas dela. Com parcela já paga (ou com baixa), responde 409: estorne as baixas antes.</summary>
    [HttpPost("{id:guid}/cancelar")]
    [Idempotente]
    public async Task<ActionResult<CompraDto>> Cancelar(Guid id, CancelamentoDeCompraRequest dados, CancellationToken ct) =>
        Responder(await compras.CancelarAsync(id, dados, ct));

    private ActionResult Responder<T>(ResultadoDeCompra<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeCompra.NaoEncontrado => NotFound(),
        FalhaDeCompra.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeCompra.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeCompra.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "A compra mudou enquanto você mexia nela. Confira e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de compra sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
