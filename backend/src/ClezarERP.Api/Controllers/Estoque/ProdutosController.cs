using ClezarERP.Api.Infraestrutura.Idempotencia;
using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Produtos;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[ApiController]
[Route("api/estoque/produtos")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class ProdutosController(IProdutoService produtos, IImagemDoProdutoService imagens) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<ProdutoResumoDto>> Listar([FromQuery] ListagemQuery consulta, CancellationToken ct) =>
        await produtos.ListarAsync(consulta.ParaParametros(), ct);

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProdutoDto>> Obter(Guid id, CancellationToken ct) => Responder(await produtos.ObterAsync(id, ct));

    [HttpPost]
    [Idempotente]
    public async Task<ActionResult<ProdutoDto>> Criar(ProdutoRequest dados, CancellationToken ct)
    {
        var resultado = await produtos.CriarAsync(dados, ct);
        return resultado.Sucesso ? CreatedAtAction(nameof(Obter), new { id = resultado.Valor!.Id }, resultado.Valor) : Responder(resultado);
    }

    /// <summary>Muda preço, categoria, selos ou situação de vários produtos de uma vez: tudo ou nada.</summary>
    [HttpPost("edicao-em-lote")]
    [Idempotente]
    public async Task<ActionResult<EdicaoEmLoteDto>> EditarEmLote(EdicaoEmLoteRequest dados, [FromServices] IEdicaoEmLoteDeProdutoService edicao, CancellationToken ct)
    {
        var resultado = await edicao.AplicarAsync(dados, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError(resultado.Campo!, resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ProdutoDto>> Atualizar(Guid id, ProdutoRequest dados, CancellationToken ct)
    {
        if (dados.Versao is null)
        {
            ModelState.AddModelError(nameof(ProdutoRequest.Versao), "Informe a versão do cadastro que está sendo editada.");
            return ValidationProblem(ModelState);
        }

        return Responder(await produtos.AtualizarAsync(id, dados, ct));
    }

    /// <summary>Com histórico não se exclui: desativa e deixa de aparecer nas buscas.</summary>
    [HttpPost("{id:guid}/desativar")]
    public async Task<ActionResult<ProdutoDto>> Desativar(Guid id, CancellationToken ct) => Responder(await produtos.AlterarSituacaoAsync(id, false, ct));

    [HttpPost("{id:guid}/reativar")]
    public async Task<ActionResult<ProdutoDto>> Reativar(Guid id, CancellationToken ct) => Responder(await produtos.AlterarSituacaoAsync(id, true, ct));

    /// <summary>Adiciona uma foto ao produto (a primeira vira a principal; no máximo 10).</summary>
    [HttpPost("{id:guid}/imagens")]
    public async Task<ActionResult<ProdutoDto>> AdicionarImagem(Guid id, ImagemRequest dados, CancellationToken ct) => Responder(await imagens.AdicionarAsync(id, dados, ct));

    [HttpDelete("{id:guid}/imagens/{imagemId:guid}")]
    public async Task<ActionResult<ProdutoDto>> RemoverImagem(Guid id, Guid imagemId, CancellationToken ct) => Responder(await imagens.RemoverAsync(id, imagemId, ct));

    [HttpPost("{id:guid}/imagens/{imagemId:guid}/principal")]
    public async Task<ActionResult<ProdutoDto>> TornarImagemPrincipal(Guid id, Guid imagemId, CancellationToken ct) => Responder(await imagens.TornarPrincipalAsync(id, imagemId, ct));

    /// <summary>Muda a ordem das fotos; a primeira da lista é a principal.</summary>
    [HttpPut("{id:guid}/imagens/ordem")]
    public async Task<ActionResult<ProdutoDto>> ReordenarImagens(Guid id, OrdemDasImagensRequest dados, CancellationToken ct) => Responder(await imagens.ReordenarAsync(id, dados, ct));

    private ActionResult Responder(ResultadoDeProduto resultado)
    {
        switch (resultado.Falha)
        {
            case null:
                return Ok(resultado.Valor);
            case FalhaDeProduto.NaoEncontrado or FalhaDeProduto.ImagemNaoEncontrada:
                return NotFound();
            case FalhaDeProduto.ReferenciaEmUso:
                return new ObjectResult(new ValidationProblemDetails(new Dictionary<string, string[]> { ["referencia"] = ["Já existe um produto com esta referência."] })
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Referência já cadastrada.",
                })
                {
                    StatusCode = StatusCodes.Status409Conflict,
                };
            default:
                var (campo, mensagem) = resultado.Falha switch
                {
                    FalhaDeProduto.MarcaInvalida => ("marcaId", "Escolha uma marca ativa."),
                    FalhaDeProduto.CategoriaInvalida => ("categoriaId", "Escolha uma categoria ativa."),
                    FalhaDeProduto.ColecaoInvalida => ("colecaoId", "Escolha uma coleção ativa."),
                    FalhaDeProduto.ComposicaoInvalida => ("composicaoId", "Escolha uma composição ativa."),
                    FalhaDeProduto.SeloInvalido => ("seloIds", "Escolha selos ativos."),
                    FalhaDeProduto.GradeInvalida => ("gradeId", "Escolha uma grade ativa."),
                    FalhaDeProduto.ImagemInvalida => ("dadosBase64", "Envie uma foto JPEG, PNG ou WebP de até 3 MB."),
                    FalhaDeProduto.PrecoDeTamanhoInvalido => ("precosDosTamanhos", "Informe tamanhos que existem na grade do produto, sem repetir."),
                    FalhaDeProduto.LimiteDeImagens => ("imagens", "O produto já tem 10 fotos: uma principal e 9 extras."),
                    FalhaDeProduto.EstoqueInicialInvalido => ("estoqueInicial", "Há tamanho repetido ou que não é da grade escolhida."),
                    _ => ("gradeId", "A grade do produto não pode ser trocada."),
                };
                ModelState.AddModelError(campo, mensagem);
                return ValidationProblem(ModelState);
        }
    }
}
