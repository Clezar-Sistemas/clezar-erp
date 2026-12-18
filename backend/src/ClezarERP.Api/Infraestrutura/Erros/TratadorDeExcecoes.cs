using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Excecoes;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Erros;

/// <summary>Converte exceções em ProblemDetails. Detalhes internos e stack trace nunca vão ao cliente.</summary>
public sealed partial class TratadorDeExcecoes(IProblemDetailsService problemas, ILogger<TratadorDeExcecoes> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(httpContext);
        ArgumentNullException.ThrowIfNull(exception);

        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            httpContext.Response.StatusCode = 499;
            return true;
        }

        if (exception is ListagemInvalidaException listagem)
        {
            httpContext.Response.StatusCode = StatusCodes.Status400BadRequest;
            return await problemas.TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = httpContext,
                ProblemDetails = new ValidationProblemDetails(new Dictionary<string, string[]> { [listagem.Campo] = [listagem.Message] })
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Não foi possível montar a lista.",
                },
            });
        }

        var (status, titulo) = exception switch
        {
            RegraDeNegocioException e => (StatusCodes.Status422UnprocessableEntity, e.Message),
            DbUpdateConcurrencyException => (StatusCodes.Status409Conflict,
                "O registro foi alterado por outra pessoa. Recarregue e tente novamente."),
            BadHttpRequestException e => (e.StatusCode, "Não foi possível entender os dados enviados. Confira e tente de novo."),
            _ => (StatusCodes.Status500InternalServerError, "Algo deu errado. Tente de novo em instantes; se continuar, avise o suporte."),
        };

        if (status >= 500)
        {
            ErroNaoTratado(logger, exception, httpContext.Request.Method, httpContext.Request.Path);
        }

        httpContext.Response.StatusCode = status;
        return await problemas.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = new ProblemDetails { Status = status, Title = titulo },
        });
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Erro não tratado em {Metodo} {Rota}")]
    private static partial void ErroNaoTratado(ILogger logger, Exception exception, string metodo, PathString rota);
}
