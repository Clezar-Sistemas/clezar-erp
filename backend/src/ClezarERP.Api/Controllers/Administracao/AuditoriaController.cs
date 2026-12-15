using ClezarERP.Api.Infraestrutura.Seguranca;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Plataforma.Auditoria;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ClezarERP.Api.Controllers.Administracao;

/// <summary>Consulta do log de alterações da empresa (só leitura: o log é imutável).</summary>
[ApiController]
[Authorize(Policy = PoliticasDeSeguranca.ComEmpresa)]
[Route("api/administracao/auditoria")]
public sealed class AuditoriaController(IAuditoriaService auditoria) : ControllerBase
{
    [HttpGet]
    public async Task<PaginaDeResultado<RegistroDeAuditoriaDto>> Listar([FromQuery] FiltroDeAuditoria filtro, CancellationToken ct) =>
        await auditoria.ListarAsync(filtro, ct);

    [HttpGet("entidades")]
    public async Task<IReadOnlyList<string>> Entidades(CancellationToken ct) => await auditoria.EntidadesAsync(ct);
}
