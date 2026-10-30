using System.Security.Claims;
using ClezarERP.Application.Comum.Abstractions;

namespace ClezarERP.Api.Infraestrutura.Tenancy;

internal sealed class HttpTenantContext(IHttpContextAccessor accessor) : ITenantContext
{
    private ClaimsPrincipal? Usuario => accessor.HttpContext?.User;

    public Guid? EmpresaId => LerGuid(Usuario?.FindFirstValue(ClaimsDoSistema.EmpresaId));

    public Guid? UsuarioId => LerGuid(Usuario?.FindFirstValue(ClaimsDoSistema.UsuarioId));

    private static Guid? LerGuid(string? valor) => Guid.TryParse(valor, out var id) ? id : null;
}
