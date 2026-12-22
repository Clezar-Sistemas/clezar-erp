using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Consultas;
using ClezarERP.Application.Vendas.Registros;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Vendas;

/// <summary>Vendas de balcão e de WhatsApp: listar, ver, registrar (estoque, contas a receber e recebimento na hora) e cancelar. Não há edição: cancela e refaz.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/vendas")]
public sealed class VendasController(IVendaService vendas, IConsultasDeVendasService consultas, IDevolucaoDeVendaService devolucoes) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<VendaResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await vendas.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Os totais do que a lista mostra (vendido e cancelado), com a mesma busca e os mesmos filtros dela.</summary>
    [HttpGet("totais")]
    public async Task<TotaisDeVendasDto> Totais([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await vendas.TotaisAsync(consulta.ParaParametros(), ct);

    /// <summary>Produtos ativos com preços e saldo por tamanho, para o PDV (busca por referência ou nome, e por coleção; no máximo 30).</summary>
    [HttpGet("produtos")]
    public async Task<IReadOnlyList<ProdutoParaVendaDto>> Produtos([FromQuery] string? busca, [FromQuery] Guid? colecaoId, CancellationToken ct) =>
        await vendas.ProdutosParaVendaAsync(busca, colecaoId, ct);

    /// <summary>O que se vendeu de cada produto no período (padrão: do começo do mês até hoje).</summary>
    [HttpGet("por-produto")]
    public async Task<ActionResult<VendasPorProdutoDto>> PorProduto([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct) =>
        Responder(await consultas.PorProdutoAsync(de, ate, ct));

    /// <summary>As vendas do período por dia, por cliente e por meio de pagamento.</summary>
    [HttpGet("resumo")]
    public async Task<ActionResult<ResumoDeVendasDto>> Resumo([FromQuery] DateOnly? de, [FromQuery] DateOnly? ate, CancellationToken ct) =>
        Responder(await consultas.ResumoAsync(de, ate, ct));

    /// <summary>Quanto o cliente (ou o revendedor) já comprou (vendas geradas).</summary>
    [HttpGet("pessoa/{pessoaId:guid}/resumo")]
    public async Task<ResumoDoClienteDto> ResumoDaPessoa(Guid pessoaId, CancellationToken ct) => await consultas.ResumoDoClienteAsync(pessoaId, ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<VendaDto>> Obter(Guid id, CancellationToken ct) => Responder(await vendas.ObterAsync(id, ct));

    /// <summary>Os títulos da venda e os que os substituíram, para rastrear o recebimento.</summary>
    [HttpGet("{id:guid}/titulos")]
    public async Task<ActionResult<IReadOnlyList<ContaReceberDto>>> Titulos(Guid id, CancellationToken ct) => Responder(await vendas.TitulosAsync(id, ct));

    /// <summary>Registra a venda: itens, saída de estoque, contas a receber e o recebimento na hora (dinheiro e PIX), tudo ou nada.</summary>
    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<VendaDto>> Registrar(VendaRequest dados, CancellationToken ct)
    {
        var resultado = await vendas.RegistrarAsync(dados, ct);
        return resultado.Sucesso ? StatusCode(StatusCodes.Status201Created, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Corrige o que não move peça nem dinheiro: cliente, data e observação.</summary>
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<VendaDto>> Editar(Guid id, EdicaoDeVendaRequest dados, [FromServices] IEdicaoDeVendaService edicao, CancellationToken ct) =>
        Responder(await edicao.EditarAsync(id, dados, ct));

    /// <summary>Cancela a venda: devolve as peças ao estoque, estorna o recebido na hora e cancela o que estava a receber. Com recebimento posterior, responde 409.</summary>
    [HttpPost("{id:guid}/cancelar")]
    [Idempotente]
    public async Task<ActionResult<VendaDto>> Cancelar(Guid id, CancelamentoDeVendaRequest dados, CancellationToken ct) =>
        Responder(await vendas.CancelarAsync(id, dados, ct));

    /// <summary>Devolve peças da venda, com ou sem troca: o valor paga o que se leva, abate o a receber e o resto sai de uma conta.</summary>
    [HttpPost("{id:guid}/devolucoes")]
    [Idempotente]
    public async Task<ActionResult<VendaDto>> Devolver(Guid id, DevolucaoRequest dados, CancellationToken ct) =>
        Responder(await devolucoes.RegistrarAsync(id, dados, ct));

    private ActionResult<T> Responder<T>(ResultadoDeVenda<T> resultado) => resultado.Falha switch
    {
        null => Ok(resultado.Valor),
        FalhaDeVenda.NaoEncontrado => NotFound(),
        FalhaDeVenda.Invalido => Invalida(resultado.Campo!, resultado.Mensagem!),
        FalhaDeVenda.NaoPermitido => Problem(statusCode: StatusCodes.Status409Conflict, title: resultado.Mensagem),
        FalhaDeVenda.Conflito => Problem(statusCode: StatusCodes.Status409Conflict, title: "O estoque ou a venda mudou enquanto você mexia nela. Confira e tente de novo."),
        _ => throw new InvalidOperationException($"Falha de venda sem resposta HTTP: {resultado.Falha}."),
    };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
