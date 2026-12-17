using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ClezarERP.Api.Infraestrutura.Validacao;

/// <summary>Valida cada argumento da action com o <see cref="IValidator{T}"/> registrado e devolve 400 com os campos inválidos.</summary>
public sealed class FiltroDeValidacao(IServiceProvider services) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        foreach (var argumento in context.ActionArguments.Values.Where(a => a is not null))
        {
            var tipoValidador = typeof(IValidator<>).MakeGenericType(argumento!.GetType());
            if (services.GetService(tipoValidador) is not IValidator validador)
            {
                continue;
            }

            var resultado = await validador.ValidateAsync(new ValidationContext<object>(argumento), context.HttpContext.RequestAborted);
            foreach (var erro in resultado.Errors)
            {
                context.ModelState.AddModelError(erro.PropertyName, erro.ErrorMessage);
            }
        }

        if (!context.ModelState.IsValid)
        {
            context.Result = new BadRequestObjectResult(new ValidationProblemDetails(context.ModelState)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Confira os dados informados.",
            });
            return;
        }

        await next();
    }
}
