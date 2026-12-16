using ClezarERP.Application.Financeiro.Meios;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>
/// Meios de pagamento da empresa (dinheiro, PIX, cartão...), cadastrados com os parâmetros de como o dinheiro chega e, no cartão, a
/// tabela de taxas por bandeira e parcelas.
/// </summary>
[Route("api/financeiro/meios-de-pagamento")]
[Route("api/compras/meios-de-pagamento")]
[Route("api/encomendas/meios-de-pagamento")]
[Route("api/fichas/meios-de-pagamento")]
[Route("api/vendas/meios-de-pagamento")]
public sealed class MeiosDePagamentoController(IMeioDePagamentoService meios)
    : CadastrosComNomeController<MeioDePagamentoDto, MeioDePagamentoResumoDto, MeioDePagamentoRequest>(meios)
{
    protected override string MensagemDeNomeEmUso => "Já existe um meio de pagamento com este nome.";

    /// <summary>Cria os meios mais comuns que ainda não existem (Dinheiro, PIX, débito e crédito). Devolve só os criados.</summary>
    [HttpPost("comuns")]
    public async Task<IReadOnlyList<MeioDePagamentoResumoDto>> CriarComuns(CancellationToken ct) => await meios.CriarMeiosComunsAsync(ct);
}
