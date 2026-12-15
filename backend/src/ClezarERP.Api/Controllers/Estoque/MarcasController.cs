using ClezarERP.Application.Estoque.Marcas;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

[Route("api/estoque/marcas")]
public sealed class MarcasController(IMarcaService marcas) : CadastrosComNomeController<MarcaDto, MarcaResumoDto, MarcaRequest>(marcas)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma marca com este nome.";
}
