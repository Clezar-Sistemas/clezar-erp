using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Estoque.Importacao;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Estoque;

/// <summary>Importação de produtos por planilha: lê o arquivo, confere as linhas (que a tela deixa corrigir) e grava só se todas valem.</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/estoque/produtos/importacao")]
public sealed class ImportacaoDeProdutosController(IImportadorDeProdutos importador, ILeitorDaImportacao leitor, IOpcoesDaImportacao opcoes) : ControllerBase
{
    [HttpGet("opcoes")]
    public async Task<ActionResult<OpcoesDaImportacaoDto>> Opcoes(CancellationToken ct) => Ok(await opcoes.ObterAsync(ct));

    /// <summary>Arquivo que não se consegue ler (formato, tamanho, cabeçalho) é 400.</summary>
    [HttpPost("leitura")]
    public ActionResult<PlanilhaLidaDto> Ler(LeituraDeImportacaoRequest dados) => Responder(leitor.Ler(dados));

    /// <summary>Com <c>apenasValidar</c>, só confere e devolve o relatório; sem ele, grava se não houver nenhum erro. Erro de linha vai no corpo (200).</summary>
    [HttpPost]
    public async Task<ActionResult<ResultadoDaImportacaoDto>> Importar(ImportacaoDeProdutosRequest dados, CancellationToken ct) => Responder(await importador.ImportarAsync(dados, ct));

    private ActionResult<T> Responder<T>(ResultadoDeArquivo<T> resultado)
        where T : class
    {
        if (resultado.Sucesso)
        {
            return Ok(resultado.Valor);
        }

        ModelState.AddModelError("arquivo", resultado.Mensagem!);
        return ValidationProblem(ModelState);
    }
}
