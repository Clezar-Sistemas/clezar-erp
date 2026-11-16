using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>
/// Os endpoints de todo cadastro com nome. Cada cadastro só dá a rota e a mensagem de nome repetido e recebe o serviço
/// dele; o contrato HTTP segue por cadastro, com os DTOs próprios.
/// </summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public abstract class CadastrosComNomeController<TDto, TResumo, TRequest>(ICadastroComNomeService<TDto, TResumo, TRequest> servico) : ControllerBase
    where TDto : ICadastroComNomeDto
    where TRequest : ICadastroComNomeRequest
{
    /// <summary>"Já existe uma marca com este nome." Entra no erro de nome repetido.</summary>
    protected abstract string MensagemDeNomeEmUso { get; }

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
            ModelState.AddModelError(nameof(ICadastroComNomeRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await servico.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<TDto>> Desativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<TDto>> Reativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, true, ct));

    private ActionResult<TDto> Responder(ResultadoDeCadastro<TDto> resultado) =>
        resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha switch
            {
                FalhaDeCadastro.NaoEncontrado => NotFound(),
                FalhaDeCadastro.ReferenciaInvalida => ValidationProblem(new ValidationProblemDetails(new Dictionary<string, string[]> { [""] = ["Um dos itens escolhidos não existe mais."] })),
                _ => new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["nome"] = [MensagemDeNomeEmUso] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Nome já cadastrado.",
                })
                { StatusCode = StatusCodes.Status409Conflict },
            };
}
