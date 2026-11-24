using System.Text.RegularExpressions;
using ClezarERP.Application.Comum.Abstractions;
using Serilog.Context;

namespace ClezarERP.Api.Infraestrutura.Observabilidade;

/// <summary>Garante um X-Correlation-Id por requisição (aceita o do cliente se for seguro) e o põe em todos os logs.</summary>
public sealed partial class CorrelacaoMiddleware(RequestDelegate proximo)
{
    public const string Cabecalho = "X-Correlation-Id";

    public async Task InvokeAsync(HttpContext http)
    {
        ArgumentNullException.ThrowIfNull(http);

        var recebido = http.Request.Headers[Cabecalho].ToString();
        var id = Seguro().IsMatch(recebido) ? recebido : Guid.NewGuid().ToString("N");
        http.Response.Headers[Cabecalho] = id;

        // Já corrigido pelo tratamento dos cabeçalhos de proxy: é o IP do cliente, não o do Tailscale Serve.
        using (LogContext.PushProperty("CorrelationId", id))
        using (LogContext.PushProperty("IpDoCliente", http.Connection.RemoteIpAddress?.ToString()))
        {
            await proximo(http);
        }
    }

    [GeneratedRegex("^[A-Za-z0-9-]{8,64}$")]
    private static partial Regex Seguro();
}

/// <summary>Depois da autenticação: acrescenta usuário e empresa aos logs.</summary>
public sealed class IdentidadeNoLogMiddleware(RequestDelegate proximo)
{
    public async Task InvokeAsync(HttpContext http, ITenantContext tenant)
    {
        ArgumentNullException.ThrowIfNull(http);
        ArgumentNullException.ThrowIfNull(tenant);

        using (LogContext.PushProperty("UsuarioId", tenant.UsuarioId))
        using (LogContext.PushProperty("EmpresaId", tenant.EmpresaId))
        {
            await proximo(http);
        }
    }
}
