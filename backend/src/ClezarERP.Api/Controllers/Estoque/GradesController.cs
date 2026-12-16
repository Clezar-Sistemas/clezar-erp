using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Grades;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[ApiController]
[Route("api/estoque/grades")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class GradesController(IGradeService grades) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<GradeResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await grades.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<GradeDto>> Obter(Guid id, CancellationToken ct) => Responder(await grades.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<GradeDto>> Criar(GradeRequest dados, CancellationToken ct)
    {
        var resultado = await grades.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<GradeDto>> Atualizar(Guid id, GradeRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(GradeRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await grades.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<GradeDto>> Desativar(Guid id, CancellationToken ct) => Responder(await grades.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<GradeDto>> Reativar(Guid id, CancellationToken ct) => Responder(await grades.AlterarSituacaoAsync(id, true, ct));

    private ActionResult Responder(ResultadoDeGrade resultado)
    {
        switch (resultado.Falha)
        {
            case null:
                return Ok(resultado.Valor);
            case FalhaDeGrade.NaoEncontrada:
                return NotFound();
            case FalhaDeGrade.NomeEmUso:
                return new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["nome"] = ["Já existe uma grade com este nome."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Nome já cadastrado.",
                })
                {
                    StatusCode = StatusCodes.Status409Conflict,
                };
            case FalhaDeGrade.TamanhosRepetidos:
                ModelState.AddModelError("tamanhos", "Há tamanhos repetidos na grade. Para trocar o nome de dois tamanhos entre si, faça em duas edições.");
                return ValidationProblem(ModelState);
            case FalhaDeGrade.TamanhoComMovimentacao:
                ModelState.AddModelError("tamanhos", "Um dos tamanhos que você tirou já teve movimentação de estoque e não pode ser removido.");
                return ValidationProblem(ModelState);
            default:
                ModelState.AddModelError("tamanhos", "Um dos tamanhos não pertence a esta grade.");
                return ValidationProblem(ModelState);
        }
    }
}
