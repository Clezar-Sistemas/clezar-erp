using System.Collections;
using System.Reflection;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Produtos;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>Monta o pedido (e os itens por tamanho) pelos nomes dos parâmetros do construtor: campo novo não precisa de código aqui.</summary>
internal static class MontadorDoPedido
{
    public static ProdutoRequest Montar(LinhaValida linha, IReadOnlyDictionary<string, object?> cadastros)
    {
        var valores = new Dictionary<string, object?>(linha.Valores, StringComparer.Ordinal);
        foreach (var (nome, valor) in cadastros)
        {
            valores[nome] = valor;
        }

        foreach (var (grupo, itens) in linha.PorTamanho)
        {
            var lista = (IList)Activator.CreateInstance(typeof(List<>).MakeGenericType(grupo.Item))!;
            foreach (var item in itens)
            {
                lista.Add(Construir(grupo.Item, item));
            }

            valores[grupo.Lista.Name] = lista;
        }

        foreach (var propriedade in typeof(ProdutoRequest).GetProperties())
        {
            if (propriedade.GetCustomAttribute<LigadoQuandoHouverAttribute>() is { } ligado)
            {
                valores[propriedade.Name] = valores.GetValueOrDefault(ligado.Propriedade) is ICollection { Count: > 0 };
            }
        }

        return (ProdutoRequest)Construir(typeof(ProdutoRequest), valores);
    }

    private static object Construir(Type tipo, Dictionary<string, object?> valores)
    {
        var construtor = tipo.GetConstructors().MaxBy(c => c.GetParameters().Length)!;
        return construtor.Invoke(
        [
            .. construtor.GetParameters().Select(p =>
                valores.TryGetValue(p.Name!, out var valor) && valor is not null ? valor
                : p.HasDefaultValue ? p.DefaultValue
                : p.ParameterType.IsValueType ? Activator.CreateInstance(p.ParameterType)
                : p.ParameterType == typeof(string) ? ""
                : null),
        ]);
    }
}
