using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Textos;

namespace ClezarERP.Domain.Comum;

/// <summary>
/// As categorias de uma empresa vistas como árvore: caminho, nível, altura, descendentes e a ordem de exibição.
/// Só leitura sobre o que foi carregado; quem grava decide com base nestas respostas. Serve a qualquer categoria em árvore
/// (<typeparamref name="T"/>), seja de produto, financeira ou outra.
/// </summary>
public sealed class ArvoreDeCategorias<T>
    where T : CategoriaEmArvore
{
    /// <summary>Quantos níveis a árvore pode ter (a raiz é o nível 1). Limite técnico, não de negócio.</summary>
    public const int ProfundidadeMaxima = 8;

    public const string Separador = " › ";

    private readonly Dictionary<Guid, T> _porId;
    private readonly ILookup<Guid?, T> _filhas;

    public ArvoreDeCategorias(IEnumerable<T> categorias)
    {
        ArgumentNullException.ThrowIfNull(categorias);
        var lista = categorias.ToList();
        _porId = lista.ToDictionary(c => c.Id);
        _filhas = lista.ToLookup(c => c.ParentId);
    }

    public T? Obter(Guid id) => _porId.GetValueOrDefault(id);

    /// <summary>As filhas diretas de uma categoria (ou as raízes, com <c>null</c>), em ordem alfabética.</summary>
    public IReadOnlyList<T> Filhas(Guid? paiId) => [.. _filhas[paiId].OrderBy(c => c.Nome, Comparer<string>.Create(TextoParaComparar.Comparar)).ThenBy(c => c.Nome, StringComparer.Ordinal)];

    /// <summary>1 para a raiz, 2 para as filhas dela, e assim por diante.</summary>
    public int Nivel(Guid id) => Ancestrais(id).Count;

    /// <summary>"Feminino › Adulto › Curto".</summary>
    public string Caminho(Guid id) => string.Join(Separador, Ancestrais(id).Select(c => c.Nome));

    /// <summary>Quantos níveis a categoria ocupa com tudo que está abaixo dela: 1 se não tem filhas.</summary>
    public int Altura(Guid id) => 1 + _filhas[id].Select(f => Altura(f.Id)).DefaultIfEmpty(0).Max();

    /// <summary>A própria categoria ou alguma abaixo dela (mover uma categoria para dentro de si mesma faria um ciclo).</summary>
    public bool EhDaSubarvore(Guid raiz, Guid candidata) => Ancestrais(candidata).Any(c => c.Id == raiz);

    /// <summary>Tudo que está abaixo da categoria, em qualquer nível (ela mesma não entra).</summary>
    public IReadOnlyList<T> Descendentes(Guid id) => [.. EmOrdemDeArvore().Where(c => c.Id != id && EhDaSubarvore(id, c.Id))];

    public bool TemFilhasAtivas(Guid id) => _filhas[id].Any(f => f.Ativo);

    /// <summary>
    /// As achadas no lugar delas na árvore: elas mesmas, todas as categorias acima de cada uma e tudo que está abaixo (só o que
    /// <paramref name="abaixoPode"/> aceitar; uma categoria recusada leva junto as que estão abaixo dela). É o que uma busca mostra
    /// para a pessoa ver "Curto" dentro de "Feminino › Adulto", e não solto.
    /// </summary>
    public HashSet<Guid> NoContexto(IEnumerable<Guid> achadas, Func<T, bool>? abaixoPode = null)
    {
        ArgumentNullException.ThrowIfNull(achadas);
        var achadasSet = achadas.ToHashSet();
        var resultado = new HashSet<Guid>();

        foreach (var id in achadasSet)
        {
            foreach (var acima in Ancestrais(id))
            {
                resultado.Add(acima.Id);
            }
        }

        // Em ordem de árvore o pai vem antes dos filhos: uma passada só junta toda a descendência.
        var abaixo = new HashSet<Guid>(achadasSet);
        foreach (var categoria in EmOrdemDeArvore())
        {
            if (categoria.ParentId is { } pai && abaixo.Contains(pai) && (abaixoPode?.Invoke(categoria) ?? true))
            {
                abaixo.Add(categoria.Id);
                resultado.Add(categoria.Id);
            }
        }

        return resultado;
    }

    /// <summary>Todas, cada categoria seguida das suas filhas (irmãs em ordem alfabética): a ordem em que a árvore se lê.</summary>
    public IReadOnlyList<T> EmOrdemDeArvore()
    {
        var resultado = new List<T>(_porId.Count);
        void Visitar(Guid? paiId)
        {
            foreach (var categoria in Filhas(paiId))
            {
                resultado.Add(categoria);
                Visitar(categoria.Id);
            }
        }

        Visitar(null);
        return resultado;
    }

    /// <summary>Da raiz até a categoria, nesta ordem.</summary>
    private List<T> Ancestrais(Guid id)
    {
        var caminho = new List<T>();
        var atual = Obter(id);
        while (atual is not null)
        {
            caminho.Add(atual);
            if (caminho.Count > ProfundidadeMaxima * 4)
            {
                throw new InvalidOperationException("A árvore de categorias tem um ciclo.");
            }

            atual = atual.ParentId is { } pai ? Obter(pai) : null;
        }

        caminho.Reverse();
        return caminho;
    }
}
