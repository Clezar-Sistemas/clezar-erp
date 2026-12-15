using ClezarERP.Application.Estoque.Colecoes;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[Route("api/estoque/colecoes")]
public sealed class ColecoesController(IColecaoService colecoes) : CadastrosComNomeController<ColecaoDto, ColecaoResumoDto, ColecaoRequest>(colecoes)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma coleção com este nome.";
}
