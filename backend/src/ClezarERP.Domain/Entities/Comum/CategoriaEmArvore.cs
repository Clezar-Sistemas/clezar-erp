namespace ClezarERP.Domain.Entities.Comum;

/// <summary>
/// Categoria em árvore de vários níveis (<see cref="ParentId"/> nulo é raiz). Serve de base a toda categoria do sistema (de
/// produto, financeira...), cada uma na sua tabela. O nome é único entre irmãs, sem diferenciar maiúsculas de minúsculas. Uma
/// coisa pode ficar em qualquer categoria, não só nas folhas. As regras da árvore (ciclo, profundidade, caminho) estão em
/// <see cref="Domain.Comum.ArvoreDeCategorias{T}"/>. Com histórico não é excluída: é desativada e some das buscas.
/// </summary>
public abstract class CategoriaEmArvore : EntidadeTenant
{
    public string Nome { get; set; } = "";

    public Guid? ParentId { get; set; }

    public bool Ativo { get; set; } = true;
}
