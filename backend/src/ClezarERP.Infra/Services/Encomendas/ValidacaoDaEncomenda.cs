using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Financeiro;
using ClezarERP.Infra.Services.Vendas;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>As conferências do pedido e da entrega de encomendas: funções puras sobre o que chegou na requisição, sem banco.</summary>
internal static class ValidacaoDaEncomenda
{
    public static (string Campo, string Mensagem)? Pedido(EncomendaRequest dados, DateOnly hoje)
    {
        if (dados.ClienteId == Guid.Empty)
        {
            return ("clienteId", "Escolha o cliente.");
        }

        if (dados.DataDoPedido > hoje)
        {
            return ("dataDoPedido", "A data do pedido não pode ser no futuro.");
        }

        if (dados.PrevisaoDeEntrega < dados.DataDoPedido)
        {
            return ("previsaoDeEntrega", "A previsão de entrega não pode ser antes do pedido.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (dados.Itens is not { Count: > 0 })
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Count > 200)
        {
            return ("itens", "A encomenda aceita no máximo 200 itens.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            if (ValidacaoDoItem.Conferir(item, i) is { } recusado)
            {
                return recusado;
            }

            if (item.Quantidade is < 1 or > 99_999)
            {
                return ($"itens[{i}].quantidade", "A quantidade vai de 1 a 99999.");
            }

            if (item.PrecoUnitario is { } preco && (preco < 0 || preco > 999_999m || preco != decimal.Round(preco, 2)))
            {
                return ($"itens[{i}].precoUnitario", "O preço não pode ser negativo e tem no máximo 2 casas.");
            }
        }

        return Pagamentos(dados.Pagamentos);
    }

    public static (string Campo, string Mensagem)? Entrega(EntregaRequest dados, DateOnly hoje)
    {
        if (dados.ClienteId == Guid.Empty)
        {
            return ("clienteId", "Escolha o cliente.");
        }

        if (dados.Data > hoje)
        {
            return ("data", "A data da entrega não pode ser no futuro.");
        }

        if (dados.Itens is null || dados.ItensDeEstoque is null)
        {
            return ("itens", "Informe o que está sendo entregue.");
        }

        if (dados.Itens.Count + dados.ItensDeEstoque.Count == 0)
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Select(i => i.ItemDeEncomendaId).Distinct().Count() != dados.Itens.Count || dados.Itens.Any(i => i.ItemDeEncomendaId == Guid.Empty || i.Quantidade is < 1 or > 99_999))
        {
            return ("itens", "Há item repetido, sem encomenda ou com quantidade fora de 1 a 99999.");
        }

        for (var i = 0; i < dados.ItensDeEstoque.Count; i++)
        {
            var item = dados.ItensDeEstoque[i];
            if (item.SkuId == Guid.Empty || item.Quantidade is < 1 or > 99_999 || item.Desconto < 0 || item.PrecoUnitario is < 0)
            {
                return ($"itensDeEstoque[{i}]", "Escolha o produto e o tamanho, com quantidade de 1 a 99999 e sem valores negativos.");
            }
        }

        if (dados.Desconto < 0 || dados.Desconto != decimal.Round(dados.Desconto, 2))
        {
            return ("desconto", "O desconto não pode ser negativo e tem no máximo 2 casas.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        return Pagamentos(dados.Pagamentos);
    }

    private static (string Campo, string Mensagem)? Pagamentos(IReadOnlyList<PagamentoDaVendaRequest>? pagamentos)
    {
        if (pagamentos is null)
        {
            return ("pagamentos", "Informe os pagamentos (pode ser nenhum).");
        }

        if (pagamentos.Count > 10)
        {
            return ("pagamentos", "No máximo 10 pagamentos.");
        }

        for (var i = 0; i < pagamentos.Count; i++)
        {
            var p = pagamentos[i];
            if (p.MeioDePagamentoId == Guid.Empty)
            {
                return ($"pagamentos[{i}].meioDePagamentoId", "Escolha o meio de pagamento.");
            }

            if (p.Valor <= 0 || p.Valor > 999_999_999m || p.Valor != decimal.Round(p.Valor, 2))
            {
                return ($"pagamentos[{i}].valor", "O valor do pagamento deve ser maior que zero, com até 2 casas.");
            }

            if (p.Parcelas is < 1 or > 24)
            {
                return ($"pagamentos[{i}].parcelas", "As parcelas vão de 1 a 24.");
            }
        }

        return null;
    }
}
