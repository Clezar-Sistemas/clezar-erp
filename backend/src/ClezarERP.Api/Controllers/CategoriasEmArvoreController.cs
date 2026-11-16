using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Categorias;
using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>
/// Os endpoints de toda categoria em árvore. Cada categoria só dá a rota e recebe o serviço dela; o contrato HTTP segue por
/// categoria, com os DTOs próprios.
/// </summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public abstract class CategoriasEmArvoreController<TDto, TResumo, TRequest>(ICategoriaEmArvoreService<TDto, TResumo, TRequest> servico) : ControllerBase
    where TDto : ICategoriaEmArvoreDto
    where TRequest : ICategoriaEmArvoreRequest
{
    [HttpGet]
    public async Task<PaginaDeResultado<TResumo>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await servico.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Todas as categorias da empresa na ordem da árvore, sem paginar: alimenta os seletores de categoria.</summary>
    [HttpGet("arvore")]
    public async Task<IReadOnlyList<TResumo>> Arvore(CancellationToken ct) => await servico.ArvoreAsync(ct);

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
            ModelState.AddModelError(nameof(ICategoriaEmArvoreRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await servico.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<TDto>> Desativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<TDto>> Reativar(Guid id, CancellationToken ct) => Responder(await servico.AlterarSituacaoAsync(id, true, ct));

    private ActionResult Responder(ResultadoDeCategoria<TDto> resultado) =>
        resultado.Falha switch
        {
            null => Ok(resultado.Valor),
            FalhaDeCategoria.NaoEncontrada => NotFound(),
            FalhaDeCategoria.NomeEmUso => Conflito("nome", "Nome já cadastrado.", "Já existe uma categoria com este nome nesse nível."),
            FalhaDeCategoria.TemFilhasAtivas => Conflito("situacao", "Categoria com subcategorias ativas.", "Desative antes as subcategorias ativas desta categoria."),
            FalhaDeCategoria.PaiNaoEncontrado => Invalida("parentId", "A categoria de cima não foi encontrada."),
            FalhaDeCategoria.PaiInativo => Invalida("parentId", "A categoria de cima está desativada."),
            FalhaDeCategoria.CicloNaoPermitido => Invalida("parentId", "Uma categoria não pode ficar dentro dela mesma nem de uma das suas subcategorias."),
            FalhaDeCategoria.ProfundidadeExcedida => Invalida("parentId", "A árvore de categorias não pode ter tantos níveis."),
            _ => throw new InvalidOperationException($"Falha de categoria sem resposta HTTP: {resultado.Falha}."),
        };

    private static ObjectResult Conflito(string campo, string titulo, string mensagem) =>
        new(new ValidationProblemDetails(new Dictionary<string, string[]> { [campo] = [mensagem] }) { Status = StatusCodes.Status409Conflict, Title = titulo })
        {
            StatusCode = StatusCodes.Status409Conflict,
        };

    private ActionResult Invalida(string campo, string mensagem)
    {
        ModelState.AddModelError(campo, mensagem);
        return ValidationProblem(ModelState);
    }
}
