using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Application.Financeiro.Titulos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>
/// Os endpoints de todo título (a receber e a pagar): listar, ver, lançar, baixar, estornar a baixa e cancelar. Cada um só dá a rota e o serviço.
/// </summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public abstract class TitulosController<TDto, TRequest>(ITituloService<TDto, TRequest> servico) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<TDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await servico.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Os totais do que a lista mostra (aberto, vencido, a vencer e quitado), com os mesmos filtros e busca dela.</summary>
    [HttpGet("totais")]
    public async Task<TotaisDeTitulosDto> Totais([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await servico.TotaisAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TDto>> Obter(Guid id, CancellationToken ct) => Responder(await servico.ObterAsync(id, ct));

    /// <summary>Lança o título; se for parcelado, um por parcela. Devolve todos, na ordem das parcelas.</summary>
    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<IReadOnlyList<TDto>>> Criar(TRequest dados, CancellationToken ct)
    {
        var resultado = await servico.CriarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    [HttpGet("{id:guid}/baixas")]
    public async Task<ActionResult<IReadOnlyList<BaixaDto>>> Baixas(Guid id, CancellationToken ct) => Responder(await servico.BaixasAsync(id, ct));

    /// <summary>Recebe ou paga (total ou parcial), lança no extrato da conta e devolve o título atualizado.</summary>
    [HttpPost("{id:guid}/baixas")]
    [Idempotente]
    public async Task<ActionResult<TDto>> Baixar(Guid id, BaixaRequest dados, CancellationToken ct) => Responder(await servico.BaixarAsync(id, dados, ct));

    /// <summary>Desfaz uma baixa: o título volta a dever o valor e o extrato da conta ganha o lançamento contrário. Exige o motivo.</summary>
    [HttpPost("{id:guid}/baixas/{baixaId:guid}/estornar")]
    [Idempotente]
    public async Task<ActionResult<TDto>> Estornar(Guid id, Guid baixaId, EstornoRequest dados, CancellationToken ct) => Responder(await servico.EstornarBaixaAsync(id, baixaId, dados, ct));

    [HttpPost("{id:guid}/cancelar")]
    public async Task<ActionResult<TDto>> Cancelar(Guid id, CancellationToken ct) => Responder(await servico.CancelarAsync(id, ct));

    protected ActionResult Responder<T>(ResultadoDeTitulo<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeTitulo.NaoEncontrado => NotFound(),
        FalhaDeTitulo.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeTitulo.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeTitulo.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "O título mudou enquanto você lançava. Confira o saldo e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de título sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}

[Route("api/financeiro/contas-a-receber")]
public sealed class ContasAReceberController(IContaReceberService contas) : TitulosController<ContaReceberDto, ContaReceberRequest>(contas)
{
    /// <summary>
    /// Troca títulos a receber por outros: o cliente com 5 títulos passa a ter 1 ou 2, ou as parcelas dele passam a ser devidas por uma operadora.
    /// Os trocados ficam como Substituído, sem baixa e sem lançamento no extrato. A diferença de valor fica registrada como juros ou desconto.
    /// </summary>
    [HttpPost("substituicoes")]
    [Idempotente]
    public async Task<ActionResult<SubstituicaoDto>> Substituir(SubstituicaoRequest dados, CancellationToken ct)
    {
        var resultado = await contas.SubstituirAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }
}

[Route("api/financeiro/contas-a-pagar")]
public sealed class ContasAPagarController(IContaPagarService contas) : TitulosController<ContaPagarDto, ContaPagarRequest>(contas);
