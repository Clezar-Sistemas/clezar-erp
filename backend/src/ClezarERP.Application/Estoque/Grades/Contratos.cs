using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Estoque.Grades;

/// <summary>Linha da listagem e dos seletores. <c>Tamanhos</c> são os nomes, na ordem da grade.</summary>
public sealed record GradeResumoDto(Guid Id, string Nome, IReadOnlyList<string> Tamanhos, bool Ativo);

public sealed record TamanhoDto(Guid Id, string Nome);

public sealed record GradeDto(Guid Id, string Nome, IReadOnlyList<TamanhoDto> Tamanhos, bool Ativo, uint Versao);

/// <summary>Um tamanho da grade, na ordem em que vem. <c>Id</c> nulo é tamanho novo; com <c>Id</c>, é um que já existe (mesmo renomeado ou movido).</summary>
public sealed record TamanhoRequest(Guid? Id, string Nome);

/// <summary>
/// Dados editáveis: a grade inteira. Tamanho que não vem na lista é removido. <c>Versao</c> é obrigatória na atualização
/// (controle de edição concorrente) e vale também quando só os tamanhos mudam.
/// </summary>
public sealed record GradeRequest(string Nome, IReadOnlyList<TamanhoRequest> Tamanhos, uint? Versao);

public enum FalhaDeGrade
{
    NaoEncontrada,
    NomeEmUso,
    TamanhoInvalido,
    TamanhosRepetidos,

    /// <summary>O tamanho a remover já teve movimentação de estoque: o histórico não se perde.</summary>
    TamanhoComMovimentacao,
}

public sealed record ResultadoDeGrade(GradeDto? Valor, FalhaDeGrade? Falha)
{
    public bool Sucesso => Falha is null;

    public static ResultadoDeGrade Ok(GradeDto valor) => new(valor, null);

    public static ResultadoDeGrade Erro(FalhaDeGrade falha) => new(null, falha);
}

public interface IGradeService
{
    Task<PaginaDeResultado<GradeResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeGrade> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeGrade> CriarAsync(GradeRequest dados, CancellationToken ct);

    Task<ResultadoDeGrade> AtualizarAsync(Guid id, GradeRequest dados, CancellationToken ct);

    Task<ResultadoDeGrade> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
