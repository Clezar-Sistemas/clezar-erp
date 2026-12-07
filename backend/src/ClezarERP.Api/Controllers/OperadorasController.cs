using ClezarERP.Application.Financeiro.Operadoras;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[Route("api/operadoras")]
public sealed class OperadorasController(IOperadoraService operadoras) : CadastrosComNomeController<OperadoraDto, OperadoraResumoDto, OperadoraRequest>(operadoras)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma operadora com este nome.";
}
