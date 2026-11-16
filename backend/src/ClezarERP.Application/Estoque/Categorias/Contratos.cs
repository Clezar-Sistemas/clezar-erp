using ClezarERP.Application.Comum.Categorias;

namespace ClezarERP.Application.Estoque.Categorias;

/// <summary>
/// Linha da listagem e dos seletores. <c>Nivel</c> é 1 para a raiz. <c>Encontrada</c> é falsa só na listagem filtrada, para as
/// categorias que vêm apenas para mostrar o lugar das achadas na árvore (as de cima e as de baixo): a tela as esmaece.
/// </summary>
public sealed record CategoriaResumoDto(Guid Id, string Nome, string Caminho, int Nivel, Guid? ParentId, bool Ativo, bool Encontrada);

public sealed record CategoriaDto(Guid Id, string Nome, Guid? ParentId, string Caminho, bool Ativo, uint Versao) : ICategoriaEmArvoreDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record CategoriaRequest(string Nome, Guid? ParentId, uint? Versao) : ICategoriaEmArvoreRequest;

public interface ICategoriaService : ICategoriaEmArvoreService<CategoriaDto, CategoriaResumoDto, CategoriaRequest>;
