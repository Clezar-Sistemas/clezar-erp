using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Domain.Entities.Comum;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ClezarERP.Api.Infraestrutura.Idempotencia;

/// <summary>
/// Torna a action idempotente quando o cliente envia o cabeçalho <c>Idempotency-Key</c>: reenviar a mesma
/// requisição devolve a resposta original sem executar de novo. Sem o cabeçalho, a action roda normalmente.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class IdempotenteAttribute() : TypeFilterAttribute(typeof(FiltroDeIdempotencia));

public sealed class FiltroDeIdempotencia(IRegistroDeIdempotencia registros, ITenantContext tenant) : IAsyncResourceFilter
{
    public const string Cabecalho = "Idempotency-Key";

    private static readonly JsonSerializerOptions JsonWeb = new(JsonSerializerDefaults.Web);

    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var http = context.HttpContext;
        var chave = http.Request.Headers[Cabecalho].ToString();
        if (string.IsNullOrWhiteSpace(chave) || tenant.UsuarioId is not { } usuarioId)
        {
            await next();
            return;
        }

        if (chave.Length > 100)
        {
            context.Result = Problema(StatusCodes.Status400BadRequest, "Não foi possível enviar. Feche a tela e tente de novo.");
            return;
        }

        var hash = await CalcularHashAsync(http.Request, http.RequestAborted);
        var existente = await registros.BuscarAsync(usuarioId, chave, http.RequestAborted);

        if (existente is not null)
        {
            context.Result = Reaproveitar(existente, hash, http);
            return;
        }

        var registro = await registros.ReservarAsync(usuarioId, tenant.EmpresaId, chave, hash, http.RequestAborted);
        if (registro is null)
        {
            // Outra requisição com a mesma chave ganhou a corrida.
            context.Result = Problema(StatusCodes.Status409Conflict, "Ainda estamos gravando. Aguarde alguns segundos e confira na lista antes de tentar de novo.");
            return;
        }

        var executado = await next();

        if (executado.Exception is not null || StatusDe(executado.Result) >= 500)
        {
            // Falha do servidor não é "resposta definitiva": libera a chave para nova tentativa.
            await registros.LiberarAsync(registro.Id);
            return;
        }

        var status = StatusDe(executado.Result);
        var corpo = executado.Result is ObjectResult { Value: { } valor } ? JsonSerializer.Serialize(valor, valor.GetType(), JsonWeb) : null;
        await registros.ConcluirAsync(registro.Id, status, corpo);
    }

    private static int StatusDe(IActionResult? resultado) => resultado switch
    {
        ObjectResult o => o.StatusCode ?? StatusCodes.Status200OK,
        StatusCodeResult s => s.StatusCode,
        _ => StatusCodes.Status200OK,
    };

    private static IActionResult Reaproveitar(IdempotencyRecord existente, string hash, HttpContext http)
    {
        if (existente.HashRequisicao != hash)
        {
            return Problema(StatusCodes.Status422UnprocessableEntity, "Este envio já foi feito com outros dados. Confira na lista o que foi gravado antes de tentar de novo.");
        }

        if (existente.StatusCode is not { } status)
        {
            return Problema(StatusCodes.Status409Conflict, "Ainda estamos gravando. Aguarde alguns segundos e confira na lista antes de tentar de novo.");
        }

        http.Response.Headers["Idempotency-Replayed"] = "true";
        return existente.Corpo is null
            ? new StatusCodeResult(status)
            : new ContentResult { StatusCode = status, Content = existente.Corpo, ContentType = "application/json" };
    }

    private static ObjectResult Problema(int status, string titulo) =>
        new(new ProblemDetails { Status = status, Title = titulo }) { StatusCode = status };

    private static async Task<string> CalcularHashAsync(HttpRequest request, CancellationToken ct)
    {
        request.EnableBuffering();
        using var memoria = new MemoryStream();
        await request.Body.CopyToAsync(memoria, ct);
        request.Body.Position = 0;

        var cabecalho = Encoding.UTF8.GetBytes($"{request.Method} {request.Path}{request.QueryString}\n");
        return Convert.ToHexString(SHA256.HashData([.. cabecalho, .. memoria.ToArray()]));
    }
}
