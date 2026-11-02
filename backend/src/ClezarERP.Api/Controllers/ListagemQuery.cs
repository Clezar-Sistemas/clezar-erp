using ClezarERP.Application.Comum.Listagem;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>
/// Parâmetros de query de toda listagem (nomes em minúsculas no contrato HTTP). Use como
/// <c>[FromQuery] ListagemQuery consulta</c> e passe <see cref="ParaParametros"/> ao serviço.
/// </summary>
public sealed record ListagemQuery
{
    [FromQuery(Name = "busca")]
    public string? Busca { get; init; }

    [FromQuery(Name = "pagina")]
    public int Pagina { get; init; } = 1;

    [FromQuery(Name = "tamanho")]
    public int Tamanho { get; init; } = ParametrosDeListagem.TamanhoPadrao;

    [FromQuery(Name = "ordenar")]
    public string? Ordenar { get; init; }

    [FromQuery(Name = "filtro")]
    public string[]? Filtro { get; init; }

    public ParametrosDeListagem ParaParametros() => new()
    {
        Busca = Busca,
        Pagina = Pagina,
        Tamanho = Tamanho,
        Ordenar = Ordenar,
        Filtro = Filtro,
    };
}
