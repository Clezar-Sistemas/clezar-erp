using ClezarERP.Application.Estoque.Categorias;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Categorias de produto, em árvore.</summary>
[Route("api/categorias")]
public sealed class CategoriasController(ICategoriaService categorias) : CategoriasEmArvoreController<CategoriaDto, CategoriaResumoDto, CategoriaRequest>(categorias);
