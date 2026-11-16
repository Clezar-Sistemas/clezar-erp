using ClezarERP.Application.Comum.Abstractions;
using Microsoft.AspNetCore.Authorization;

namespace ClezarERP.Api.Infraestrutura.Seguranca;

public static class PoliticasDeSeguranca
{
    /// <summary>
    /// Usuário do sistema: autenticado, sem pendência de troca de senha e que não é administrador. É a política padrão de todo
    /// endpoint; a administração da plataforma tem a sua (<see cref="Administrador"/>) e não alcança os dados de negócio.
    /// </summary>
    public const string Padrao = "padrao";

    /// <summary>Apenas autenticado, mesmo com troca de senha pendente (usada em trocar-senha).</summary>
    public const string ApenasAutenticado = "apenas-autenticado";

    public const string Administrador = "administrador";

    /// <summary>Autenticado, sem troca de senha pendente e com uma empresa ativa na sessão (dados de negócio).</summary>
    public const string ComEmpresa = "com-empresa";

    public const string LimiteAuth = "auth";

    public static AuthorizationOptions Configurar(this AuthorizationOptions options)
    {
        var padrao = new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .RequireAssertion(ctx => !ctx.User.HasClaim(ClaimsDoSistema.TrocarSenha, "true"))
            .RequireAssertion(NaoEhAdministrador)
            .Build();

        options.DefaultPolicy = padrao;
        options.FallbackPolicy = padrao;
        options.AddPolicy(Padrao, padrao);
        options.AddPolicy(ApenasAutenticado, p => p.RequireAuthenticatedUser());
        options.AddPolicy(ComEmpresa, p => p
            .RequireAuthenticatedUser()
            .RequireAssertion(ctx => !ctx.User.HasClaim(ClaimsDoSistema.TrocarSenha, "true"))
            .RequireAssertion(NaoEhAdministrador)
            .RequireClaim(ClaimsDoSistema.EmpresaId));
        options.AddPolicy(Administrador, p => p
            .RequireAuthenticatedUser()
            .RequireAssertion(ctx => !ctx.User.HasClaim(ClaimsDoSistema.TrocarSenha, "true"))
            .RequireClaim(ClaimsDoSistema.Administrador, "true"));
        return options;
    }

    private static bool NaoEhAdministrador(AuthorizationHandlerContext ctx) => !ctx.User.HasClaim(ClaimsDoSistema.Administrador, "true");
}
