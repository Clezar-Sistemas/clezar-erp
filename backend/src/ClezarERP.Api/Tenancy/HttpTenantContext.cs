using System.Security.Claims;
using ClezarERP.Application.Abstractions;

namespace ClezarERP.Api.Tenancy;

internal sealed class HttpTenantContext(IHttpContextAccessor accessor) : ITenantContext
{
    private ClaimsPrincipal? Usuario => accessor.HttpContext?.User;

    public Guid? EmpresaId => LerGuid(Usuario?.FindFirstValue(ClaimsDoSistema.EmpresaId));

    public Guid? UsuarioId => LerGuid(Usuario?.FindFirstValue(ClaimTypes.NameIdentifier));

    private static Guid? LerGuid(string? valor) => Guid.TryParse(valor, out var id) ? id : null;
}
