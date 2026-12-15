using ClezarERP.Application.Estoque.Categorias;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

/// <summary>Categorias de produto, em árvore.</summary>
[Route("api/estoque/categorias")]
public sealed class CategoriasController(ICategoriaService categorias) : CategoriasEmArvoreController<CategoriaDto, CategoriaResumoDto, CategoriaRequest>(categorias);
