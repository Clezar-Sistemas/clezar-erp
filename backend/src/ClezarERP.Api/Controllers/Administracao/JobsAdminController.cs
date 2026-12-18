using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Plataforma.Jobs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Administracao;

/// <summary>Tarefas que só o administrador dispara (consulta de bancos etc.), com o histórico das execuções.</summary>
[ApiController]
[Route("api/administracao/jobs")]
[Authorize(Policy = PoliticasDeSeguranca.Administrador)]
public sealed class JobsAdminController(IJobsAdminService jobs, ITenantContext usuario) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<JobDto>> Listar(CancellationToken ct) => await jobs.ListarAsync(ct);

    [HttpGet("execucoes")]
    public async Task<IReadOnlyList<ExecucaoDeJobDto>> Historico([FromQuery] string? chave, CancellationToken ct) => await jobs.HistoricoAsync(chave, ct);

    /// <summary>Roda o job e responde quando termina. Falha do job é 200 com `sucesso: false` e a mensagem; 409 só se já estiver rodando.</summary>
    [HttpPost("{chave}/executar")]
    public async Task<ActionResult<ExecucaoDeJobDto>> Executar(string chave, CancellationToken ct)
    {
        var resultado = await jobs.ExecutarAsync(chave, usuario.UsuarioId, ct);
        return resultado.Sucesso
            ? Ok(resultado.Valor)
            : resultado.Falha == FalhaJob.NaoEncontrado
                ? NotFound()
                : Problem(title: "Essa tarefa já está rodando. Aguarde terminar.", statusCode: StatusCodes.Status409Conflict);
    }
}
