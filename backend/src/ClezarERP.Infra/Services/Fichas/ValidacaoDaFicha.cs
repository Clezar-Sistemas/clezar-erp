using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>As conferências da remessa e do acerto de fichas: funções puras sobre a requisição, sem banco.</summary>
internal static class ValidacaoDaFicha
{
    public static (string Campo, string Mensagem)? Remessa(FichaRequest dados, DateOnly hoje)
    {
        if (dados.RevendedorId == Guid.Empty)
        {
            return ("revendedorId", "Escolha o revendedor.");
        }

        if (dados.DataDeEnvio > hoje)
        {
            return ("dataDeEnvio", "A data de envio não pode ser no futuro.");
        }

        if (dados.PrazoDeAcerto is { } prazo && prazo < dados.DataDeEnvio)
        {
            return ("prazoDeAcerto", "O prazo de acerto não pode ser antes do envio.");
        }

        if (!ComissaoValida(dados.ComissaoPercentual))
        {
            return ("comissaoPercentual", "A comissão vai de 0 a 100%, com até 2 casas.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        return Itens(dados.Itens, "itens");
    }

    public static (string Campo, string Mensagem)? Acerto(AcertoDeFichaRequest dados, DateOnly hoje)
    {
        if (dados.Data > hoje)
        {
            return ("data", "A data do acerto não pode ser no futuro.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (dados.Itens is null || dados.Pagamentos is null)
        {
            return ("itens", "Informe o que foi vendido e devolvido.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            if (item.ItemDeFichaId == Guid.Empty || item.Vendida < 0 || item.Devolvida < 0 || item.Vendida > 99_999 || item.Devolvida > 99_999)
            {
                return ($"itens[{i}].vendida", "Vendida e devolvida não podem ser negativas.");
            }
        }

        if (dados.Itens.Select(i => i.ItemDeFichaId).Distinct().Count() != dados.Itens.Count)
        {
            return ("itens", "Há item repetido no acerto.");
        }

        if (dados.Itens.All(i => i.Vendida == 0 && i.Devolvida == 0) && dados.NovaFicha is null)
        {
            return ("itens", "Informe o que foi vendido ou devolvido.");
        }

        if (dados.NovaFicha is { } nova)
        {
            if (nova.ComissaoPercentual is { } comissao && !ComissaoValida(comissao))
            {
                return ("novaFicha.comissaoPercentual", "A comissão vai de 0 a 100%, com até 2 casas.");
            }

            if (nova.PrazoDeAcerto is { } prazo && prazo < dados.Data)
            {
                return ("novaFicha.prazoDeAcerto", "O prazo de acerto não pode ser antes do acerto.");
            }

            if (nova.Itens is null)
            {
                return ("novaFicha.itens", "Informe os itens novos (pode ser nenhum).");
            }

            if (nova.Itens.Count > 0 && Itens(nova.Itens, "novaFicha.itens") is { } itensInvalidos)
            {
                return itensInvalidos;
            }
        }

        return null;
    }

    private static (string Campo, string Mensagem)? Itens(IReadOnlyList<ItemDeFichaRequest> itens, string campo)
    {
        if (itens is not { Count: > 0 })
        {
            return (campo, "Informe ao menos um item.");
        }

        if (itens.Count > 200)
        {
            return (campo, "A ficha aceita no máximo 200 itens.");
        }

        for (var i = 0; i < itens.Count; i++)
        {
            if (itens[i].SkuId == Guid.Empty)
            {
                return ($"{campo}[{i}].skuId", "Escolha o produto e o tamanho.");
            }

            if (itens[i].Quantidade is < 1 or > 99_999)
            {
                return ($"{campo}[{i}].quantidade", "A quantidade vai de 1 a 99999.");
            }
        }

        return null;
    }

    private static bool ComissaoValida(decimal comissao) => comissao is >= 0 and <= 100 && comissao == decimal.Round(comissao, 2);
}
