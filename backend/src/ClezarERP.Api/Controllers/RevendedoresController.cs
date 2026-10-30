using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[ApiController]
[Route("api/revendedores")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class RevendedoresController(IRevendedorService revendedores) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<RevendedorResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await revendedores.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<RevendedorDto>> Obter(Guid id, CancellationToken ct) => Responder(await revendedores.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<RevendedorDto>> Criar(RevendedorRequest dados, CancellationToken ct)
    {
        var resultado = await revendedores.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<RevendedorDto>> Atualizar(Guid id, RevendedorRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(RevendedorRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await revendedores.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Revendedor com histórico não se exclui: desativa e deixa de aparecer nas buscas do PDV.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<RevendedorDto>> Desativar(Guid id, CancellationToken ct) => Responder(await revendedores.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<RevendedorDto>> Reativar(Guid id, CancellationToken ct) => Responder(await revendedores.AlterarSituacaoAsync(id, true, ct));

    private ActionResult<RevendedorDto> Responder(ResultadoRevendedor<RevendedorDto> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaRevendedor.NaoEncontrado => NotFound(),
                _ => new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["documento"] = ["Já existe um revendedor com este CPF/CNPJ."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Documento já cadastrado.",
                })
                { StatusCode = StatusCodes.Status409Conflict },
            };
}
