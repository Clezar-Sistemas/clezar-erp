using ClezarERP.Application.Catalogo;
using ClezarERP.Application.Estoque.Imagens;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[Route("api/estoque/modelos-de-catalogo")]
public sealed class ModelosDeCatalogoController(IModeloDeCatalogoService modelos, IImagemDoModeloService imagens)
    : CadastrosComNomeController<ModeloDeCatalogoDto, ModeloDeCatalogoResumoDto, ModeloDeCatalogoRequest>(modelos)
{
    protected override string MensagemDeNomeEmUso => "Já existe um modelo com este nome.";

    [HttpGet("{id:guid}/imagens")]
    public async Task<ActionResult<ArquivosDoModeloDto>> LerImagens(Guid id, CancellationToken ct) =>
        await imagens.LerAsync(id, ct) is { } arquivos ? arquivos : NotFound();

    [HttpPost("imagens")]
    public async Task<ActionResult<ImagemDoModeloDto>> EnviarImagem(ImagemRequest dados, CancellationToken ct)
    {
        if (await imagens.EnviarAsync(dados, ct) is { } imagem)
        {
            return imagem;
        }

        ModelState.AddModelError("dadosBase64", "Envie uma imagem JPEG, PNG ou WebP de até 3 MB.");
        return ValidationProblem(ModelState);
    }
}
