using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Api.Infraestrutura.Seguranca;

/// <summary>
/// Cria o primeiro administrador global a partir de variáveis de ambiente (Bootstrap__Login, Bootstrap__Senha,
/// Bootstrap__Nome). Roda só enquanto não existe nenhum; a senha obriga troca no primeiro login.
/// </summary>
public static partial class BootstrapAdministrador
{
    public static async Task ExecutarAsync(IServiceProvider services, IConfiguration configuracao, ILogger logger)
    {
        var login = configuracao["Bootstrap:Login"]?.Trim().ToLowerInvariant();
        var senha = configuracao["Bootstrap:Senha"];
        if (string.IsNullOrWhiteSpace(login) || string.IsNullOrEmpty(senha))
        {
            return;
        }

        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ClezarDbContext>();
        if (await db.Usuarios.AnyAsync(u => u.AdministradorGlobal))
        {
            return;
        }

        if (!PoliticaDeSenha.Atende(senha, login))
        {
            throw new InvalidOperationException("Bootstrap__Senha não atende à política de senha.");
        }

        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<Usuario>>();
        var admin = new Usuario
        {
            Nome = configuracao["Bootstrap:Nome"] ?? "Administrador",
            Login = login,
            AdministradorGlobal = true,
        };
        admin.SenhaHash = hasher.HashPassword(admin, senha);
        db.Usuarios.Add(admin);
        await db.SaveChangesAsync();
        AdministradorCriado(logger, login);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Administrador inicial criado: {Login}. Troque a senha no primeiro acesso.")]
    private static partial void AdministradorCriado(ILogger logger, string login);
}
