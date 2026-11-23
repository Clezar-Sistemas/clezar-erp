using ClezarERP.Application.Compras.Registros;

namespace ClezarERP.Infra.Services.Compras;

/// <summary>
/// As regras de forma de uma compra, sem banco: o que falta, o que passa do limite e se o total fecha. Devolve o campo e o motivo da
/// primeira falha. Fornecedor, condição e categoria existirem é conferido por quem gera as contas a pagar.
/// </summary>
internal static class ValidacaoDeCompra
{
    public const int MaximoDeItens = 200;

    private const decimal LimiteDeQuantidade = 999_999m;
    private const decimal LimiteDoValorUnitario = 999_999m;
    private const decimal LimiteDoTotal = 999_999_999m;

    public static (string Campo, string Mensagem)? Validar(CompraRequest dados)
    {
        if (dados.FornecedorId == Guid.Empty)
        {
            return ("fornecedorId", "Escolha o fornecedor.");
        }

        if (dados.CondicaoDePagamentoId == Guid.Empty)
        {
            return ("condicaoDePagamentoId", "Escolha a condição de pagamento.");
        }

        if (dados.CategoriaFinanceiraId == Guid.Empty)
        {
            return ("categoriaFinanceiraId", "Escolha a categoria de despesa.");
        }

        if (dados.DocumentoDoFornecedor is { Length: > 60 })
        {
            return ("documentoDoFornecedor", "O documento do fornecedor tem no máximo 60 letras.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (dados.Itens is not { Count: > 0 })
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Count > MaximoDeItens)
        {
            return ("itens", $"A compra aceita no máximo {MaximoDeItens} itens.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            if (ValidarItem(dados.Itens[i], i) is { } falha)
            {
                return falha;
            }
        }

        if (dados.Desconto < 0 || dados.Desconto != decimal.Round(dados.Desconto, 2))
        {
            return ("desconto", "O desconto não pode ser negativo e tem no máximo 2 casas.");
        }

        if (dados.Frete < 0 || dados.Frete != decimal.Round(dados.Frete, 2))
        {
            return ("frete", "O frete não pode ser negativo e tem no máximo 2 casas.");
        }

        var subtotal = dados.Itens.Sum(i => decimal.Round(i.Quantidade * i.ValorUnitario, 2, MidpointRounding.AwayFromZero));
        if (dados.Desconto > subtotal)
        {
            return ("desconto", "O desconto passa do valor dos itens.");
        }

        var total = subtotal - dados.Desconto + dados.Frete;
        if (total <= 0)
        {
            return ("itens", "O total da compra precisa ser maior que zero.");
        }

        return total > LimiteDoTotal ? ("itens", "O total da compra passa de R$ 999.999.999,00.") : null;
    }

    private static (string Campo, string Mensagem)? ValidarItem(ItemDeCompraRequest item, int indice)
    {
        var prefixo = $"itens[{indice}]";

        if (string.IsNullOrWhiteSpace(item.Descricao) || item.Descricao.Trim().Length > 200)
        {
            return ($"{prefixo}.descricao", "Descreva o item (até 200 letras).");
        }

        if (item.Unidade is { } unidade && unidade.Trim().Length > 10)
        {
            return ($"{prefixo}.unidade", "A unidade tem no máximo 10 letras.");
        }

        if (item.Quantidade <= 0 || item.Quantidade > LimiteDeQuantidade || item.Quantidade != decimal.Round(item.Quantidade, 3))
        {
            return ($"{prefixo}.quantidade", "A quantidade deve ser maior que zero, com até 3 casas.");
        }

        if (item.ValorUnitario < 0 || item.ValorUnitario > LimiteDoValorUnitario || item.ValorUnitario != decimal.Round(item.ValorUnitario, 4))
        {
            return ($"{prefixo}.valorUnitario", "O valor unitário não pode ser negativo e tem até 4 casas.");
        }

        return null;
    }
}
