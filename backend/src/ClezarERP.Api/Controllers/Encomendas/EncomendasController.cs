using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Encomendas.Registros;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Encomendas;

/// <summary>Encomendas do cliente: registrar (com o sinal), fabricar por item, entregar (vira venda) e cancelar. Não há edição.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/encomendas")]
public sealed class EncomendasController(IEncomendaService encomendas, IConsultasDeEncomendasService consultas) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<EncomendaResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await consultas.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Os totais do que a lista mostra (em andamento, atrasadas, próximas do prazo e o que falta entregar), com a mesma busca e os mesmos filtros dela.</summary>
    [HttpGet("totais")]
    public async Task<TotaisDeEncomendasDto> Totais([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await consultas.TotaisAsync(consulta.ParaParametros(), ct);

    /// <summary>As encomendas do cliente que ainda não foram entregues nem canceladas, pela previsão de entrega.</summary>
    [HttpGet("cliente/{clienteId:guid}/em-andamento")]
    public async Task<IReadOnlyList<EncomendaResumoDto>> EmAndamentoDoCliente(Guid clienteId, CancellationToken ct) =>
        await consultas.EmAndamentoDoClienteAsync(clienteId, ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EncomendaDto>> Obter(Guid id, CancellationToken ct) => Responder(await encomendas.ObterAsync(id, ct));

    /// <summary>Registra a encomenda: número ENC, o sinal (recebido na hora se dinheiro ou PIX) e o restante a receber. Não mexe no estoque.</summary>
    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<EncomendaDto>> Registrar(EncomendaRequest dados, CancellationToken ct)
    {
        var resultado = await encomendas.RegistrarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Corrige a encomenda: sem entrega, muda tudo; com entrega, só a previsão e a observação.</summary>
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<EncomendaDto>> Editar(Guid id, EdicaoDeEncomendaRequest dados, [FromServices] IEdicaoDeEncomendaService edicao, CancellationToken ct) =>
        Responder(await edicao.EditarAsync(id, dados, ct));

    /// <summary>Registra o que foi fabricado agora, por item (positivo soma; negativo corrige, nunca abaixo do já entregue).</summary>
    [HttpPost("{id:guid}/producao")]
    [Idempotente]
    public async Task<ActionResult<EncomendaDto>> Producao(Guid id, ProducaoRequest dados, CancellationToken ct) =>
        Responder(await encomendas.RegistrarProducaoAsync(id, dados, ct));

    /// <summary>Coloca a encomenda aberta em produção, antes de haver peça pronta.</summary>
    [HttpPost("{id:guid}/iniciar-producao")]
    [Idempotente]
    public async Task<ActionResult<EncomendaDto>> IniciarProducao(Guid id, CancellationToken ct) =>
        Responder(await encomendas.IniciarProducaoAsync(id, ct));

    /// <summary>Volta para aberta a encomenda em produção sem nada fabricado nem entregue.</summary>
    [HttpPost("{id:guid}/desfazer-producao")]
    [Idempotente]
    public async Task<ActionResult<EncomendaDto>> DesfazerProducao(Guid id, CancellationToken ct) =>
        Responder(await encomendas.DesfazerProducaoAsync(id, ct));

    /// <summary>Entrega peças fabricadas de uma ou mais encomendas do cliente (e, se quiser, do estoque): vira uma venda e passa os recebíveis para ela.</summary>
    [HttpPost("entregas")]
    [Idempotente]
    public async Task<ActionResult<ResultadoDaEntregaDto>> Entregar(EntregaRequest dados, CancellationToken ct)
    {
        var resultado = await encomendas.EntregarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Cancela a encomenda sem entrega; o fabricado pode virar estoque.</summary>
    [HttpPost("{id:guid}/cancelar")]
    [Idempotente]
    public async Task<ActionResult<EncomendaDto>> Cancelar(Guid id, CancelamentoDeEncomendaRequest dados, CancellationToken ct) =>
        Responder(await encomendas.CancelarAsync(id, dados, ct));

    private ActionResult<T> Responder<T>(ResultadoDeEncomenda<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeEncomenda.NaoEncontrado => NotFound(),
        FalhaDeEncomenda.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeEncomenda.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeEncomenda.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "A encomenda ou o estoque mudou enquanto você mexia nela. Confira e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de encomenda sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
