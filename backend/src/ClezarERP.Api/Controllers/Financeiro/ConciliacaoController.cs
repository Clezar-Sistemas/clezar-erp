using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Conciliacao;
using ClezarERP.Application.Financeiro.Titulos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>Importação do extrato OFX do banco e conciliação dos lançamentos com os títulos.</summary>
[ApiController]
[Route("api/financeiro/conciliacao")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class ConciliacaoController(IConciliacaoService conciliacao) : ControllerBase
{
    /// <summary>Lê o arquivo OFX (em base64) e grava os lançamentos novos da conta. O que já foi importado não duplica.</summary>
    [HttpPost("extratos")]
    [Idempotente]
    public async Task<ActionResult<ExtratoImportadoDto>> Importar(ImportarExtratoRequest dados, CancellationToken ct)
    {
        var resultado = await conciliacao.ImportarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    [HttpGet("extratos")]
    public async Task<PaginaDeResultado<ExtratoImportadoDto>> Extratos([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await conciliacao.ExtratosAsync(consulta.ParaParametros(), ct);

    /// <summary>Os lançamentos do banco. Filtros: <c>conta</c>, <c>status</c> (Pendente, Conciliada, Ignorada) e <c>data</c> (<c>de..ate</c>).</summary>
    [HttpGet("transacoes")]
    public async Task<PaginaDeResultado<TransacaoBancariaDto>> Transacoes([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await conciliacao.TransacoesAsync(consulta.ParaParametros(), ct);

    [HttpGet("transacoes/{id:guid}/sugestoes")]
    public async Task<ActionResult<IReadOnlyList<SugestaoDeConciliacaoDto>>> Sugestoes(Guid id, CancellationToken ct) => Responder(await conciliacao.SugestoesAsync(id, ct));

    [HttpGet("transacoes/{id:guid}/candidatos")]
    public async Task<ActionResult<IReadOnlyList<CandidatoDeConciliacaoDto>>> Candidatos(Guid id, CancellationToken ct) => Responder(await conciliacao.CandidatosAsync(id, ct));

    /// <summary>Baixa os títulos escolhidos pelo lançamento: a soma do que se movimenta é exatamente o valor do banco.</summary>
    [HttpPost("transacoes/{id:guid}/conciliar")]
    [Idempotente]
    public async Task<ActionResult<ResultadoDaConciliacaoDto>> Conciliar(Guid id, ConciliarRequest dados, CancellationToken ct) => Responder(await conciliacao.ConciliarAsync(id, dados, ct));

    /// <summary>As baixas já lançadas na conta, de perto da data do lançamento e sem vínculo com o banco (para quem baixou à mão antes de importar).</summary>
    [HttpGet("transacoes/{id:guid}/baixas-existentes")]
    public async Task<ActionResult<IReadOnlyList<BaixaExistenteDto>>> BaixasExistentes(Guid id, CancellationToken ct) => Responder(await conciliacao.BaixasExistentesAsync(id, ct));

    /// <summary>Liga o lançamento a baixas que já existem, sem lançar nada: a soma delas tem de bater com o valor do banco.</summary>
    [HttpPost("transacoes/{id:guid}/vincular")]
    [Idempotente]
    public async Task<ActionResult<ResultadoDaConciliacaoDto>> Vincular(Guid id, VincularRequest dados, CancellationToken ct) => Responder(await conciliacao.VincularAsync(id, dados, ct));

    /// <summary>Desfaz a conciliação: estorna as baixas que ela lançou e volta o lançamento a pendente.</summary>
    [HttpPost("transacoes/{id:guid}/desfazer")]
    public async Task<ActionResult<TransacaoBancariaDto>> Desfazer(Guid id, DesfazerRequest dados, CancellationToken ct) => Responder(await conciliacao.DesfazerAsync(id, dados, ct));

    [HttpPost("transacoes/{id:guid}/ignorar")]
    public async Task<ActionResult<TransacaoBancariaDto>> Ignorar(Guid id, IgnorarRequest dados, CancellationToken ct) => Responder(await conciliacao.IgnorarAsync(id, dados, ct));

    [HttpPost("transacoes/{id:guid}/reabrir")]
    public async Task<ActionResult<TransacaoBancariaDto>> Reabrir(Guid id, CancellationToken ct) => Responder(await conciliacao.ReabrirAsync(id, ct));

    private ActionResult Responder<T>(ResultadoDeTitulo<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeTitulo.NaoEncontrado => NotFound(),
        FalhaDeTitulo.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeTitulo.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeTitulo.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "Outra pessoa mexeu nisto ao mesmo tempo. Atualize a tela e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de conciliação sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
