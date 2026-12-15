using ClezarERP.Application.Impressao;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Impressao;

[Route("api/impressao/espelhos-de-impressao")]
public sealed class EspelhosDeImpressaoController(IEspelhoDeImpressaoService espelhos)
    : CadastrosComNomeController<EspelhoDeImpressaoDto, EspelhoDeImpressaoDto, EspelhoDeImpressaoRequest>(espelhos)
{
    protected override string MensagemDeNomeEmUso => "Já existe um espelho com este nome.";
}
