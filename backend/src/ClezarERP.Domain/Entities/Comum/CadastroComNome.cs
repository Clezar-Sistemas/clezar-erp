namespace ClezarERP.Domain.Entities.Comum;

/// <summary>
/// Cadastro de apoio que só tem nome (<see cref="Estoque.Marca"/>, <see cref="Estoque.Colecao"/>...). O nome é único por empresa,
/// sem diferenciar maiúsculas de minúsculas. Com histórico não é excluído: é desativado e some das buscas.
/// </summary>
public abstract class CadastroComNome : EntidadeTenant
{
    public string Nome { get; set; } = "";

    public bool Ativo { get; set; } = true;
}
