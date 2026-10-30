using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[ApiController]
[Route("api/clientes")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class ClientesController(IClienteService clientes) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<ClienteResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await clientes.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ClienteDto>> Obter(Guid id, CancellationToken ct) => Responder(await clientes.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<ClienteDto>> Criar(ClienteRequest dados, CancellationToken ct)
    {
        var resultado = await clientes.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ClienteDto>> Atualizar(Guid id, ClienteRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(ClienteRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await clientes.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Cliente com histórico não se exclui: desativa e deixa de aparecer nas buscas do PDV.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<ClienteDto>> Desativar(Guid id, CancellationToken ct) => Responder(await clientes.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<ClienteDto>> Reativar(Guid id, CancellationToken ct) => Responder(await clientes.AlterarSituacaoAsync(id, true, ct));

    private ActionResult<ClienteDto> Responder(ResultadoCliente<ClienteDto> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaCliente.NaoEncontrado => NotFound(),
                _ => new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["documento"] = ["Já existe um cliente com este CPF/CNPJ."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Documento já cadastrado.",
                })
                { StatusCode = StatusCodes.Status409Conflict },
            };
}
