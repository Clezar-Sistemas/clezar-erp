using ClezarERP.Application.Encomendas.Registros;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>O que identifica o item pedido: o produto do cadastro ou, sob medida, a descrição e o preço.</summary>
internal static class ValidacaoDoItem
{
    public static (string Campo, string Mensagem)? Conferir(ItemDeEncomendaRequest item, int indice)
    {
        if (item.SkuId == Guid.Empty)
        {
            return ($"itens[{indice}].skuId", "Escolha o produto e o tamanho.");
        }

        if (item.SkuId is null)
        {
            if (string.IsNullOrWhiteSpace(item.Descricao) || item.Descricao.Length > 200)
            {
                return ($"itens[{indice}].descricao", "Descreva a peça (até 200 letras).");
            }

            if (item.DoEstoque)
            {
                return ($"itens[{indice}].doEstoque", "A peça sob medida não vem do estoque.");
            }

            if (item.PrecoUnitario is not > 0)
            {
                return ($"itens[{indice}].precoUnitario", "Informe o preço da peça sob medida.");
            }
        }

        if (item.Tamanho is { Length: > 40 })
        {
            return ($"itens[{indice}].tamanho", "O tamanho tem no máximo 40 letras.");
        }

        return item.Observacao is { Length: > 300 } ? ($"itens[{indice}].observacao", "A observação do item tem no máximo 300 letras.") : null;
    }
}
