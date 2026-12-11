using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>A recusa de um pagamento: de quem veio (financeiro), em qual campo (já com o índice, como <c>pagamentos[0].parcelas</c>) e o motivo.</summary>
internal sealed record RecusaDoRecebimento(FalhaDeTitulo Falha, string? Campo, string Mensagem);

/// <summary>
/// Como um documento (venda, encomenda) recebe os pagamentos que a pessoa informou: confere os meios e gera as contas a receber de cada um
/// com a origem do documento. O meio que não aguarda conciliação (dinheiro, PIX) é recebido na hora, na conta dele, com baixa automática.
/// </summary>
internal static class RecebimentoDoDocumento
{
    /// <summary>
    /// Cada meio existe, está ativo e, se recebe na hora, tem a conta em que cai. O meio em que o cliente paga a taxa só vale onde o documento
    /// sabe repassá-la (a venda); no sinal da encomenda ainda não.
    /// </summary>
    public static (string Campo, string Mensagem)? ConferirMeios(IReadOnlyList<PagamentoDaVendaRequest> pagamentos, IReadOnlyDictionary<Guid, MeioDePagamento> meios, bool aceitaTaxaDoCliente = false)
    {
        for (var i = 0; i < pagamentos.Count; i++)
        {
            var campo = $"pagamentos[{i}].meioDePagamentoId";
            if (!meios.TryGetValue(pagamentos[i].MeioDePagamentoId, out var meio))
            {
                return (campo, "O meio de pagamento não foi encontrado.");
            }

            if (!meio.Ativo)
            {
                return (campo, $"O meio {meio.Nome} está desativado.");
            }

            if (!aceitaTaxaDoCliente && meio.QuemPagaATaxa == QuemPagaATaxa.Cliente && meio.Tipo.EhCartao())
            {
                return (campo, $"O meio {meio.Nome} cobra a taxa do cliente, o que o sinal da encomenda ainda não trata. Use um meio em que a empresa assume a taxa.");
            }

            if (!meio.AguardaConciliacao && meio.ContaBancariaId is null)
            {
                return (campo, $"O meio {meio.Nome} é recebido na hora, mas não tem a conta em que o dinheiro cai. Configure no cadastro do meio.");
            }

            var troco = pagamentos[i].Troco ?? 0m;
            if (troco != 0 && (troco < 0 || troco != decimal.Round(troco, 2) || meio.Tipo != MetodoDePagamento.Dinheiro || meio.AguardaConciliacao))
            {
                return ($"pagamentos[{i}].troco", "Só há troco em dinheiro recebido na hora, com no máximo 2 casas e sem ser negativo.");
            }
        }

        return null;
    }

    /// <summary>Gera as contas a receber do pagamento e, se o meio é imediato, recebe na hora. Devolve a recusa, ou nada.</summary>
    public static async Task<RecusaDoRecebimento?> ReceberAsync(
        IContaReceberService receber,
        PagamentoDaVendaRequest pagamento,
        int indice,
        MeioDePagamento meio,
        Guid? clienteId,
        Guid? revendedorId,
        string descricao,
        DateOnly data,
        string? observacao,
        string origemTipo,
        Guid origemId,
        CancellationToken ct)
    {
        var titulos = await receber.CriarDeOrigemAsync(
            new ContaReceberRequest(clienteId, revendedorId, descricao, pagamento.Valor, pagamento.Parcelas, data, pagamento.PrimeiroVencimento, meio.Id, pagamento.Bandeira, null, observacao, meio.QuemPagaATaxa == QuemPagaATaxa.Cliente && meio.Tipo.EhCartao()),
            origemTipo,
            origemId,
            ct);
        if (!titulos.Sucesso)
        {
            return Recusa(titulos.Falha!.Value, titulos.Campo, titulos.Mensagem, indice, "As contas a receber não puderam ser geradas.");
        }

        if (meio.AguardaConciliacao)
        {
            return null;
        }

        var troco = pagamento.Troco;
        foreach (var titulo in titulos.Valor!.Where(t => t.Status != StatusDoTitulo.Substituido))
        {
            var baixa = await receber.BaixarDaOrigemAsync(titulo.Id, new BaixaRequest(data, titulo.Valor, 0m, 0m, 0m, null, meio.ContaBancariaId!.Value, meio.Id, null, troco), ct);
            troco = 0m;
            if (!baixa.Sucesso)
            {
                return Recusa(baixa.Falha!.Value, baixa.Campo, baixa.Mensagem, indice, "O recebimento não pôde ser lançado.");
            }
        }

        return null;
    }

    private static RecusaDoRecebimento Recusa(FalhaDeTitulo falha, string? campo, string? mensagem, int indice, string padrao) =>
        new(falha, campo is null ? null : $"pagamentos[{indice}].{campo}", mensagem ?? padrao);
}
