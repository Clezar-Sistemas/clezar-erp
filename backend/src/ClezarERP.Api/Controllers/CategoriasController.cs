using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Categorias;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[ApiController]
[Route("api/categorias")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class CategoriasController(ICategoriaService categorias) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<CategoriaResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await categorias.ListarAsync(consulta.ParaParametros(), ct);

    /// <summary>Todas as categorias da empresa na ordem da árvore, sem paginar: alimenta os seletores de categoria.</summary>
    [HttpGet("arvore")]
    public async Task<IReadOnlyList<CategoriaResumoDto>> Arvore(CancellationToken ct) => await categorias.ArvoreAsync(ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CategoriaDto>> Obter(Guid id, CancellationToken ct) => Responder(await categorias.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<CategoriaDto>> Criar(CategoriaRequest dados, CancellationToken ct)
    {
        var resultado = await categorias.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CategoriaDto>> Atualizar(Guid id, CategoriaRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(CategoriaRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await categorias.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<CategoriaDto>> Desativar(Guid id, CancellationToken ct) => Responder(await categorias.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<CategoriaDto>> Reativar(Guid id, CancellationToken ct) => Responder(await categorias.AlterarSituacaoAsync(id, true, ct));

    private ActionResult Responder(ResultadoDeCategoria resultado) =>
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
