using ClezarERP.Domain.Entities.Comum;

namespace ClezarERP.Domain.Entities.Estoque;

/// <summary>
/// Um tamanho de uma <see cref="Grade"/> ("P", "M", "10"). O nome é gravado em maiúsculas e é único dentro da grade; <see cref="Ordem"/> (de 0 em diante) é a posição na grade e define a ordem em que aparece em toda tela.
/// </summary>
public sealed class Tamanho : EntidadeTenant
{
    public Guid GradeId { get; set; }

    public string Nome { get; set; } = "";

    public int Ordem { get; set; }
}
