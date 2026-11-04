using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Estoque.Categorias;

/// <summary>
/// Linha da listagem e dos seletores. <c>Nivel</c> é 1 para a raiz. <c>Encontrada</c> é falsa só na listagem filtrada, para as
/// categorias que vêm apenas para mostrar o lugar das achadas na árvore (as de cima e as de baixo): a tela as esmaece.
/// </summary>
public sealed record CategoriaResumoDto(Guid Id, string Nome, string Caminho, int Nivel, Guid? ParentId, bool Ativo, bool Encontrada);

public sealed record CategoriaDto(Guid Id, string Nome, Guid? ParentId, string Caminho, bool Ativo, uint Versao);

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record CategoriaRequest(string Nome, Guid? ParentId, uint? Versao);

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

public sealed record ResultadoDeCategoria(CategoriaDto? Valor, FalhaDeCategoria? Falha)
{
    public bool Sucesso => Falha is null;

    public static ResultadoDeCategoria Ok(CategoriaDto valor) => new(valor, null);

    public static ResultadoDeCategoria Erro(FalhaDeCategoria falha) => new(null, falha);
}

public interface ICategoriaService
{
    /// <summary>
    /// Listagem paginada. Sem ordem pedida (ou só por caminho), vem na ordem da árvore e, quando há busca ou filtro, cada categoria
    /// achada vem com as de cima e as de baixo dela (<c>Encontrada</c> é falsa nessas). Ordenar por nome ou situação devolve só as
    /// achadas, sem contexto. Colunas de ordem: caminho, nome e ativo.
    /// </summary>
    Task<PaginaDeResultado<CategoriaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Todas as categorias da empresa, sem paginar, na ordem da árvore (para seletores).</summary>
    Task<IReadOnlyList<CategoriaResumoDto>> ArvoreAsync(CancellationToken ct);

    Task<ResultadoDeCategoria> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeCategoria> CriarAsync(CategoriaRequest dados, CancellationToken ct);

    Task<ResultadoDeCategoria> AtualizarAsync(Guid id, CategoriaRequest dados, CancellationToken ct);

    Task<ResultadoDeCategoria> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
