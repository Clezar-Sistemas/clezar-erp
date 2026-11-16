using ClezarERP.Application.Compras.CondicoesDePagamento;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

[Route("api/condicoes-de-pagamento")]
public sealed class CondicoesDePagamentoController(ICondicaoDePagamentoService servico) : CadastrosComNomeController<CondicaoDePagamentoDto, CondicaoDePagamentoResumoDto, CondicaoDePagamentoRequest>(servico)
{
    protected override string MensagemDeNomeEmUso => "Já existe uma condição de pagamento com este nome.";
}
