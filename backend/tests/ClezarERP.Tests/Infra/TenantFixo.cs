using ClezarERP.Application.Abstractions;

namespace ClezarERP.Tests.Infra;

public sealed class TenantFixo(Guid? empresaId = null) : ITenantContext
{
    public Guid? EmpresaId { get; } = empresaId;

    public Guid? UsuarioId => null;
}
