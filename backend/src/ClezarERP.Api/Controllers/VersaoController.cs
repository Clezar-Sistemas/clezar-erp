using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Versão mínima do app desktop que o servidor aceita e onde baixar a nova. Vazios quando não configurados.</summary>
public sealed record VersaoDoDesktop(string? VersaoMinima, string? LinkDeDownload);

/// <summary>Anônimo: o app pergunta ao abrir, antes do login (Desktop:VersaoMinima e Desktop:LinkDeDownload).</summary>
[ApiController]
[Route("api/versao")]
public sealed class VersaoController(IConfiguration configuracao) : ControllerBase
{
    [HttpGet]
    [AllowAnonymous]
    public ActionResult<VersaoDoDesktop> Obter() =>
        new VersaoDoDesktop(Valor("Desktop:VersaoMinima"), Valor("Desktop:LinkDeDownload"));

    private string? Valor(string chave) => configuracao[chave] is { } valor && !string.IsNullOrWhiteSpace(valor) ? valor.Trim() : null;
}
