using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Comum.Categorias;

/// <summary>Dados editáveis de uma categoria em árvore. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public interface ICategoriaEmArvoreRequest
{
    string Nome { get; }

    Guid? ParentId { get; }

    uint? Versao { get; }
}

public interface ICategoriaEmArvoreDto
{
    Guid Id { get; }
}

public enum FalhaDeCategoria
{
    NaoEncontrada,
    NomeEmUso,
    PaiNaoEncontrado,
    PaiInativo,
    CicloNaoPermitido,
    ProfundidadeExcedida,
    TemFilhasAtivas,
}

public sealed record ResultadoDeCategoria<T>(T? Valor, FalhaDeCategoria? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeCategoria
{
    public static ResultadoDeCategoria<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeCategoria<T> Erro<T>(FalhaDeCategoria falha) => new(default, falha);
}

/// <summary>O que toda categoria em árvore oferece. Cada categoria só nomeia seus DTOs (o contrato HTTP segue por categoria).</summary>
public interface ICategoriaEmArvoreService<TDto, TResumo, TRequest>
    where TDto : ICategoriaEmArvoreDto
    where TRequest : ICategoriaEmArvoreRequest
{
    /// <summary>
    /// Listagem paginada. Sem ordem pedida (ou só por caminho), vem na ordem da árvore e, quando há busca ou filtro, cada categoria
    /// achada vem com as de cima e as de baixo dela (<c>Encontrada</c> é falsa nessas). Ordenar por nome ou situação devolve só as
    /// achadas, sem contexto. Colunas de ordem: caminho, nome e ativo.
    /// </summary>
    Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Todas as categorias da empresa, sem paginar, na ordem da árvore (para seletores).</summary>
    Task<IReadOnlyList<TResumo>> ArvoreAsync(CancellationToken ct);

    Task<ResultadoDeCategoria<TDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeCategoria<TDto>> CriarAsync(TRequest dados, CancellationToken ct);

    Task<ResultadoDeCategoria<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct);

    Task<ResultadoDeCategoria<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
