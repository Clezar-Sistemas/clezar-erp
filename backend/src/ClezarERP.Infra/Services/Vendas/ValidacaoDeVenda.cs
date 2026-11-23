using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Vendas;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>
/// As regras de forma de uma venda, sem banco: o que falta e o que passa do limite. O que depende dos preços do produto (o desconto
/// maior que o item, os pagamentos que não fecham com o total) é conferido depois, quando os preços são conhecidos.
/// </summary>
internal static class ValidacaoDeVenda
{
    public const int MaximoDeItens = 200;
    public const int MaximoDePagamentos = 10;

    private const int LimiteDeQuantidade = 99_999;
    private const decimal LimiteDoValor = 999_999m;

    public static (string Campo, string Mensagem)? Validar(VendaRequest dados)
    {
        if (dados.Origem is not (OrigemDaVenda.Balcao or OrigemDaVenda.WhatsApp))
        {
            return ("origem", "Por aqui só se registra venda de balcão ou de WhatsApp. Ficha e encomenda geram a venda no acerto e na entrega.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (!DuasCasas(dados.Desconto) || dados.Desconto < 0)
        {
            return ("desconto", "O desconto não pode ser negativo e tem no máximo 2 casas.");
        }

        if (dados.Itens is not { Count: > 0 })
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Count > MaximoDeItens)
        {
            return ("itens", $"A venda aceita no máximo {MaximoDeItens} itens.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            if (ValidarItem(dados.Itens[i], i) is { } falha)
            {
                return falha;
            }
        }

        if (dados.Pagamentos is not { Count: > 0 })
        {
            return ("pagamentos", "Informe como a venda foi paga.");
        }

        if (dados.Pagamentos.Count > MaximoDePagamentos)
        {
            return ("pagamentos", $"A venda aceita no máximo {MaximoDePagamentos} pagamentos.");
        }

        for (var i = 0; i < dados.Pagamentos.Count; i++)
        {
            var pagamento = dados.Pagamentos[i];
            if (pagamento.MeioDePagamentoId == Guid.Empty)
            {
                return ($"pagamentos[{i}].meioDePagamentoId", "Escolha o meio de pagamento.");
            }

            if (pagamento.Valor <= 0 || pagamento.Valor > LimiteDoValor * 1000 || !DuasCasas(pagamento.Valor))
            {
                return ($"pagamentos[{i}].valor", "O valor do pagamento deve ser maior que zero, com até 2 casas.");
            }

            if (pagamento.Parcelas is < 1 or > 24)
            {
                return ($"pagamentos[{i}].parcelas", "As parcelas vão de 1 a 24.");
            }
        }

        return null;
    }

    private static (string Campo, string Mensagem)? ValidarItem(ItemDeVendaRequest item, int indice)
    {
        var prefixo = $"itens[{indice}]";

        if (item.SkuId == Guid.Empty)
        {
            return ($"{prefixo}.skuId", "Escolha o produto e o tamanho.");
        }

        if (item.Quantidade is < 1 or > LimiteDeQuantidade)
        {
            return ($"{prefixo}.quantidade", $"A quantidade vai de 1 a {LimiteDeQuantidade}.");
        }

        if (item.PrecoUnitario is { } preco && (preco < 0 || preco > LimiteDoValor || !DuasCasas(preco)))
        {
            return ($"{prefixo}.precoUnitario", "O preço não pode ser negativo e tem no máximo 2 casas.");
        }

        return item.Desconto < 0 || item.Desconto > LimiteDoValor * 1000 || !DuasCasas(item.Desconto)
            ? ($"{prefixo}.desconto", "O desconto não pode ser negativo e tem no máximo 2 casas.")
            : null;
    }

    private static bool DuasCasas(decimal valor) => valor == decimal.Round(valor, 2);
}
