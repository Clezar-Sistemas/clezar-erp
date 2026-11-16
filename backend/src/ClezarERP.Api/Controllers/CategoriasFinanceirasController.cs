using ClezarERP.Application.Financeiro.CategoriasFinanceiras;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Categorias financeiras (de receita e de despesa), em árvore.</summary>
[Route("api/categorias-financeiras")]
public sealed class CategoriasFinanceirasController(ICategoriaFinanceiraService categorias)
    : CategoriasEmArvoreController<CategoriaFinanceiraDto, CategoriaFinanceiraResumoDto, CategoriaFinanceiraRequest>(categorias);
