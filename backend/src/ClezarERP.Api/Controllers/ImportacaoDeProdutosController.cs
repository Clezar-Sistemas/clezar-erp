using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Estoque.Importacao;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers;

/// <summary>Importação de produtos por planilha (CSV ou XLSX): confere tudo e grava só se todas as linhas valem.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/produtos/importacao")]
public sealed class ImportacaoDeProdutosController(IImportadorDeProdutos importador) : ControllerBase
{
    /// <summary>
    /// Com <c>apenasValidar</c>, só confere e devolve o relatório; sem ele, grava se não houver nenhum erro. Erro de linha vai no corpo (200);
    /// arquivo que não se consegue ler (formato, tamanho, cabeçalho) é 400.
    /// </summary>
    [HttpPost]
    public async Task<ActionResult<ResultadoDaImportacaoDto>> Importar(ImportacaoDeProdutosRequest dados, CancellationToken ct)
    {
        var resultado = await importador.ImportarAsync(dados, ct);
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError("arquivo", resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
