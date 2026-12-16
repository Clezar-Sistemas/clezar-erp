using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Pessoas;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>
/// Os endpoints de todo cadastro de pessoa. Cada cadastro só dá a rota e o nome (no singular, para as mensagens) e
/// recebe o serviço dele; o contrato HTTP segue por cadastro, com os DTOs próprios.
/// </summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public abstract class PessoasController<TDto, TResumo, TRequest>(IPessoaService<TDto, TResumo, TRequest> servico) : ControllerBase
    where TDto : IPessoaDto
    where TRequest : IPessoaRequest
{
    /// <summary>"cliente", "revendedor"... Entra nas mensagens de erro.</summary>
    protected abstract string Singular { get; }

    [HttpGet]
    public async Task<PaginaDeResultado<TResumo>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await servico.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TDto>> Obter(Guid id, CancellationToken ct) => Responder(await servico.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<TDto>> Criar(TRequest dados, CancellationToken ct)
    {
        var resultado = await servico.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<TDto>> Atualizar(Guid id, TRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(IPessoaRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await servico.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<TDto>> Desativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<TDto>> Reativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, true, ct));

    private ActionResult<TDto> Responder(ResultadoPessoa<TDto> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaPessoa.NaoEncontrado => NotFound(),
                FalhaPessoa.FotoInvalida => new BadRequestObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["foto"] = ["Envie uma imagem JPEG, PNG ou WebP de até 1 MB."] })
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Foto inválida.",
                }),
                _ => new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["documento"] = [$"Já existe um {Singular} com este CPF/CNPJ."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Documento já cadastrado.",
                })
                { StatusCode = StatusCodes.Status409Conflict },
            };
}
