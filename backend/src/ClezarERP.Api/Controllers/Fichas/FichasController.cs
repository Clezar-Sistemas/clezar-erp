using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Fichas.Registros;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Fichas;

/// <summary>Fichas de consignação do revendedor: enviar, acertar (venda do vendido, devolução e saldo mantido) e cancelar. Não há edição.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/fichas")]
public sealed class FichasController(IFichaService fichas, IConsultasDeFichasService consultas) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<FichaResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await consultas.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Os totais do que a lista mostra (em aberto, atrasadas e o que está com os revendedores), com a mesma busca e os mesmos filtros dela.</summary>
    [HttpGet("totais")]
    public async Task<TotaisDeFichasDto> Totais([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await consultas.TotaisAsync(consulta.ParaParametros(), ct);

    /// <summary>As fichas em aberto por revendedor: quanto está com cada um e há quanto tempo.</summary>
    [HttpGet("em-aberto-por-revendedor")]
    public async Task<IReadOnlyList<LinhaDeRevendedorDto>> EmAbertoPorRevendedor(CancellationToken ct) => await consultas.EmAbertoPorRevendedorAsync(ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<FichaDto>> Obter(Guid id, CancellationToken ct) => Responder(await fichas.ObterAsync(id, ct));

    /// <summary>Envia a ficha: número FIC e saída do estoque (a política de venda sem estoque vale aqui também).</summary>
    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<FichaDto>> Registrar(FichaRequest dados, CancellationToken ct)
    {
        var resultado = await fichas.RegistrarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Corrige a ficha aberta, sem acerto; a diferença das peças sai do estoque ou volta para ele.</summary>
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<FichaDto>> Editar(Guid id, EdicaoDeFichaRequest dados, [FromServices] IEdicaoDeFichaService edicao, CancellationToken ct) =>
        Responder(await edicao.EditarAsync(id, dados, ct));

    /// <summary>Acerta a ficha: gera a venda do vendido, devolve ao estoque e, se pedido, abre uma nova ficha com o saldo mantido.</summary>
    [HttpPost("{id:guid}/acertos")]
    [Idempotente]
    public async Task<ActionResult<ResultadoDoAcertoDto>> Acertar(Guid id, AcertoDeFichaRequest dados, CancellationToken ct)
    {
        var resultado = await fichas.AcertarAsync(id, dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Cancela a ficha aberta, sem acerto, devolvendo as peças ao estoque.</summary>
    [HttpPost("{id:guid}/cancelar")]
    [Idempotente]
    public async Task<ActionResult<FichaDto>> Cancelar(Guid id, CancelamentoDeFichaRequest dados, CancellationToken ct) =>
        Responder(await fichas.CancelarAsync(id, dados, ct));

    private ActionResult<T> Responder<T>(ResultadoDeFicha<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeFicha.NaoEncontrado => NotFound(),
        FalhaDeFicha.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeFicha.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeFicha.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "O estoque ou a ficha mudou enquanto você mexia nela. Confira e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de ficha sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
