using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Consultas;
using ClezarERP.Application.Estoque.Inventario;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Estoque.Produtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[ApiController]
[Route("api/estoque")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class EstoqueController(IEstoqueService estoque, IConsultasDeEstoqueService consultas) : ControllerBase
{
    /// <summary>Saldo por produto, com o total e o saldo de cada tamanho (inclusive os que nunca se moveram, com saldo zero).</summary>
    [HttpGet("saldos")]
    public async Task<PaginaDeResultado<SaldoResumoDto>> Saldos([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await estoque.ListarSaldosAsync(consulta.ParaParametros(), ct);

    /// <summary>Peças, valor ao custo e no varejo e há quanto tempo cada produto não vende.</summary>
    [HttpGet("posicao")]
    public async Task<PosicaoDoEstoqueDto> Posicao(CancellationToken ct) => await consultas.PosicaoAsync(ct);

    /// <summary>Aplica a contagem do estoque: ajusta o que difere, tudo ou nada.</summary>
    [HttpPost("inventario")]
    [Idempotente]
    public async Task<ActionResult<InventarioDto>> Inventariar(InventarioRequest dados, [FromServices] IInventarioService inventario, CancellationToken ct)
    {
        var resultado = await inventario.AplicarAsync(dados, ct);
        if (resultado.Falha == FalhaDeInventario.Conflito)
        {
            return Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem);
        }

        if (!resultado.Sucesso)
        {
            ModelState.AddModelError("itens", resultado.Mensagem!);
            return ValidationProblem(ModelState);
        }

        return Ok(resultado.Valor);
    }

    [HttpGet("movimentacoes")]
    public async Task<PaginaDeResultado<MovimentacaoResumoDto>> Movimentacoes([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await estoque.ListarMovimentacoesAsync(consulta.ParaParametros(), ct);

    /// <summary>Lança entrada, saída ou ajuste de vários tamanhos de um produto, e devolve o produto com os saldos novos.</summary>
    [HttpPost("movimentacoes")]
    [Idempotente]
    public async Task<ActionResult<ProdutoDto>> Movimentar(MovimentarRequest dados, CancellationToken ct)
    {
        var resultado = await estoque.MovimentarAsync(dados, ct);
        switch (resultado.Falha)
        {
            case null:
                return Ok(resultado.Valor);
            case FalhaDeMovimentacao.ProdutoNaoEncontrado:
                return NotFound();
            case FalhaDeMovimentacao.SaldoInsuficiente:
                ModelState.AddModelError("itens", $"O saldo do tamanho {resultado.Tamanho} não basta para essa saída.");
                return ValidationProblem(ModelState);
            case FalhaDeMovimentacao.Conflito:
                return Problem(statusCode: StatusCodes.Status409Conflict, title: "O estoque deste produto mudou enquanto você lançava. Confira os saldos e tente de novo.");
            default:
                ModelState.AddModelError("itens", "Um dos tamanhos não pertence a este produto.");
                return ValidationProblem(ModelState);
        }
    }
}
