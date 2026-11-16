using ClezarERP.Application.Financeiro.ContasBancarias;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[Route("api/contas-bancarias")]
public sealed class ContasBancariasController(IContaBancariaService servico) : CadastrosComNomeController<ContaBancariaDto, ContaBancariaResumoDto, ContaBancariaRequest>(servico)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma conta com este nome.";
}
