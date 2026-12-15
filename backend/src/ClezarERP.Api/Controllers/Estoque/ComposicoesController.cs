using ClezarERP.Application.Estoque.Composicoes;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[Route("api/estoque/composicoes")]
public sealed class ComposicoesController(IComposicaoService composicoes) : CadastrosComNomeController<ComposicaoDto, ComposicaoResumoDto, ComposicaoRequest>(composicoes)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma composição com este nome.";
}
