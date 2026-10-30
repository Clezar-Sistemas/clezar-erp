using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[ApiController]
[Route("api/fornecedores")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class FornecedoresController(IFornecedorService fornecedores) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<FornecedorResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await fornecedores.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<FornecedorDto>> Obter(Guid id, CancellationToken ct) => Responder(await fornecedores.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<FornecedorDto>> Criar(FornecedorRequest dados, CancellationToken ct)
    {
        var resultado = await fornecedores.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<FornecedorDto>> Atualizar(Guid id, FornecedorRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(FornecedorRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await fornecedores.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Fornecedor com histórico não se exclui: desativa e deixa de aparecer nas buscas do PDV.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<FornecedorDto>> Desativar(Guid id, CancellationToken ct) => Responder(await fornecedores.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<FornecedorDto>> Reativar(Guid id, CancellationToken ct) => Responder(await fornecedores.AlterarSituacaoAsync(id, true, ct));

    private ActionResult<FornecedorDto> Responder(ResultadoFornecedor<FornecedorDto> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaFornecedor.NaoEncontrado => NotFound(),
                _ => new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["documento"] = ["Já existe um fornecedor com este CPF/CNPJ."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Documento já cadastrado.",
                })
                { StatusCode = StatusCodes.Status409Conflict },
            };
}
