using ClezarERP.Application.Financeiro.CategoriasFinanceiras;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Financeiro;

/// <summary>Categorias financeiras (de receita e de despesa), em árvore.</summary>
[Route("api/financeiro/categorias-financeiras")]
[Route("api/compras/categorias-financeiras")]
public sealed class CategoriasFinanceirasController(ICategoriaFinanceiraService categorias)
    : CategoriasEmArvoreController<CategoriaFinanceiraDto, CategoriaFinanceiraResumoDto, CategoriaFinanceiraRequest>(categorias);
