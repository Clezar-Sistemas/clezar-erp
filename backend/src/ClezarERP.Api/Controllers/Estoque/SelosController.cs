using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Selos;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[Route("api/estoque/selos")]
public sealed class SelosController(ISeloService selos, IImagemDoSeloService imagens) : CadastrosComNomeController<SeloDto, SeloResumoDto, SeloRequest>(selos)
{
    protected override string MensagemDeNomeEmUso => "Já existe um selo com este nome.";

    [HttpPut("{id:guid}/imagem")]
    public async Task<ActionResult<SeloDto>> SalvarImagem(Guid id, ImagemRequest dados, CancellationToken ct) => ResponderImagem(await imagens.SalvarAsync(id, dados, ct));

    [HttpDelete("{id:guid}/imagem")]
    public async Task<ActionResult<SeloDto>> RemoverImagem(Guid id, CancellationToken ct) => ResponderImagem(await imagens.RemoverAsync(id, ct));

    private ActionResult<SeloDto> ResponderImagem(ResultadoDaImagemDoSelo resultado)
    {
        switch (resultado.Falha)
        {
            case null:
                return Ok(resultado.Valor);
            case FalhaDaImagemDoSelo.NaoEncontrado:
                return NotFound();
            default:
                ModelState.AddModelError("dadosBase64", "Envie uma imagem JPEG, PNG ou WebP de até 512 KB.");
                return ValidationProblem(ModelState);
        }
    }
}
