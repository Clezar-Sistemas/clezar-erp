using System.Security.Claims;
using ClezarERP.Application.Comum.Abstractions;

namespace ClezarERP.Api.Infraestrutura.Tenancy;

internal sealed class HttpTenantContext(IHttpContextAccessor accessor) : ITenantContext, IEmpresaDoProcesso
{
    private Guid? _empresaDoProcesso;

    private ClaimsPrincipal? Usuario => accessor.HttpContext?.User;

    // A empresa definida pelo processo só existe onde não há usuário (worker, varredura); com sessão, vale sempre a da sessão.
    public Guid? EmpresaId => LerGuid(Usuario?.FindFirstValue(ClaimsDoSistema.EmpresaId)) ?? _empresaDoProcesso;

    public Guid? UsuarioId => LerGuid(Usuario?.FindFirstValue(ClaimsDoSistema.UsuarioId));

    public void Definir(Guid empresaId) => _empresaDoProcesso = empresaId;

    private static Guid? LerGuid(string? valor) => Guid.TryParse(valor, out var id) ? id : null;
}
