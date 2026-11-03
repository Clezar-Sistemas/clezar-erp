using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Categoria do produto, em árvore de vários níveis (<see cref="ParentId"/> nulo é raiz). O nome é único entre irmãs, sem
/// diferenciar maiúsculas de minúsculas. Um produto pode ficar em qualquer categoria, não só nas folhas. As regras da árvore
/// (ciclo, profundidade, caminho) estão em <see cref="Estoque.ArvoreDeCategorias"/>.
/// Com histórico não é excluída: é desativada e some das buscas.
/// </summary>
public sealed class Categoria : EntidadeTenant
{
    public string Nome { get; set; } = "";

    public Guid? ParentId { get; set; }

    public bool Ativo { get; set; } = true;
}
