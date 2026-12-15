using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Catalogo;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[ApiController]
[Route("api/estoque/catalogo")]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
public sealed class CatalogoController(IDadosDoCatalogoService dados) : ControllerBase
{
    /// <summary>Os dados para desenhar o catálogo do recorte pedido. É consulta: POST só porque a seleção pode ser grande.</summary>
    [HttpPost("dados")]
    public async Task<DadosDoCatalogoDto> Dados(SelecaoDoCatalogoRequest selecao, CancellationToken ct) => await dados.MontarAsync(selecao, ct);
}
