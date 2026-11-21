using System.Security.Claims;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using ClaimsApp = ClezarERP.Application.Comum.Abstractions.ClaimsDoSistema;

namespace ClezarERP.Infra.Services.Identidade;

/// <summary>Emite o token de acesso da sessão (quem é o usuário, em que empresa está e se ainda precisa trocar a senha).</summary>
public interface IEmissorDeToken
{
    string Emitir(Usuario usuario, Guid? empresaId, DateTime agora);
}

public sealed class EmissorDeTokenJwt(IOptions<JwtOptions> opcoes) : IEmissorDeToken
{
    private JwtOptions Jwt => opcoes.Value;

    public string Emitir(Usuario usuario, Guid? empresaId, DateTime agora)
    {
        var claims = new List<Claim>
        {
            new(ClaimsApp.UsuarioId, usuario.Id.ToString()),
            new(ClaimsApp.Administrador, usuario.AdministradorGlobal ? "true" : "false"),
        };
        if (usuario.DeveTrocarSenha)
        {
            claims.Add(new Claim(ClaimsApp.TrocarSenha, "true"));
        }

        // Token de administrador nunca carrega empresa, mesmo que alguém peça uma.
        if (!usuario.AdministradorGlobal && empresaId is { } empresa)
        {
            claims.Add(new Claim(ClaimsApp.EmpresaId, empresa.ToString()));
        }

        var descritor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = Jwt.Issuer,
            Audience = Jwt.Audience,
            NotBefore = agora,
            Expires = agora.AddMinutes(Jwt.AccessMinutos),
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(System.Text.Encoding.UTF8.GetBytes(Jwt.Key)), SecurityAlgorithms.HmacSha256),
        };
        return new JsonWebTokenHandler().CreateToken(descritor);
    }
}
