using ClezarERP.Application.Comum.Categorias;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.CategoriasFinanceiras;

/// <summary>Linha da listagem e dos seletores (ver <c>CategoriaResumoDto</c> do Estoque). <c>Natureza</c> é a da raiz.</summary>
public sealed record CategoriaFinanceiraResumoDto(Guid Id, string Nome, NaturezaFinanceira Natureza, string Caminho, int Nivel, Guid? ParentId, bool Ativo, bool Encontrada);

public sealed record CategoriaFinanceiraDto(Guid Id, string Nome, NaturezaFinanceira Natureza, Guid? ParentId, string Caminho, bool Ativo, uint Versao) : ICategoriaEmArvoreDto;

/// <summary>
/// Dados editáveis. <c>Natureza</c> só vale na categoria principal: numa subcategoria vale a da categoria de cima, e o que vier é
/// ignorado. <c>Versao</c> é obrigatória na atualização.
/// </summary>
public sealed record CategoriaFinanceiraRequest(string Nome, NaturezaFinanceira Natureza, Guid? ParentId, uint? Versao) : ICategoriaEmArvoreRequest;

public interface ICategoriaFinanceiraService : ICategoriaEmArvoreService<CategoriaFinanceiraDto, CategoriaFinanceiraResumoDto, CategoriaFinanceiraRequest>;
