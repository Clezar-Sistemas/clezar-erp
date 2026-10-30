using System.Security.Claims;
using System.Security.Cryptography;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using ClaimsApp = ClezarERP.Application.Comum.Abstractions.ClaimsDoSistema;

namespace ClezarERP.Infra.Services.Identidade;

public sealed class AuthService(
    ClezarDbContext db,
    IPasswordHasher<Usuario> hasher,
    IOptions<JwtOptions> opcoes,
    TimeProvider relogio) : IAuthService
{
    private const int FalhasParaBloquear = 5;

    private static readonly Usuario UsuarioFalso = new();

    // Hash calculado uma vez, para gastar o mesmo tempo quando o usuário não existe.
    private readonly string _hashFalso = new PasswordHasher<Usuario>().HashPassword(UsuarioFalso, Guid.NewGuid().ToString("N"));

    private JwtOptions Jwt => opcoes.Value;

    public async Task<ResultadoAuth<SessaoAutenticada>> LoginAsync(string login, string senha, CancellationToken ct)
    {
        var chave = login.Trim().ToLowerInvariant();
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Login == chave, ct);
        var agora = relogio.GetUtcNow().UtcDateTime;

        if (usuario is null)
        {
            hasher.VerifyHashedPassword(UsuarioFalso, _hashFalso, senha);
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.CredenciaisInvalidas);
        }

        var bloqueado = usuario.BloqueadoAte is { } ate && ate > agora;
        var confere = hasher.VerifyHashedPassword(usuario, usuario.SenhaHash, senha) != PasswordVerificationResult.Failed;

        if (bloqueado || !usuario.Ativo || !confere)
        {
            if (!bloqueado && usuario.Ativo)
            {
                usuario.TentativasFalhas++;
                if (usuario.TentativasFalhas >= FalhasParaBloquear)
                {
                    var minutos = Math.Min(Math.Pow(2, usuario.TentativasFalhas - FalhasParaBloquear), 60);
                    usuario.BloqueadoAte = agora.AddMinutes(minutos);
                }

                await db.SaveChangesAsync(ct);
            }

            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.CredenciaisInvalidas);
        }

        usuario.TentativasFalhas = 0;
        usuario.BloqueadoAte = null;
        var sessao = await CriarSessaoAsync(usuario, null, Guid.NewGuid(), ct);
        return Resultado.Ok(sessao);
    }

    public async Task<ResultadoAuth<SessaoAutenticada>> RenovarAsync(string refreshToken, CancellationToken ct)
    {
        var token = await db.RefreshTokens.Include(t => t.Usuario)
            .SingleOrDefaultAsync(t => t.TokenHash == Hash(refreshToken), ct);
        var agora = relogio.GetUtcNow().UtcDateTime;

        if (token is null)
        {
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.TokenInvalido);
        }

        if (token.RevogadoEm is not null)
        {
            // Reuso de um token já trocado: a sessão inteira é considerada comprometida.
            await RevogarFamiliaAsync(token.FamiliaId, agora, ct);
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.TokenInvalido);
        }

        if (token.ExpiraEm <= agora || !token.Usuario.Ativo)
        {
            await RevogarFamiliaAsync(token.FamiliaId, agora, ct);
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.TokenInvalido);
        }

        token.RevogadoEm = agora;
        var sessao = await CriarSessaoAsync(token.Usuario, token.EmpresaAtivaId, token.FamiliaId, ct, token);
        return Resultado.Ok(sessao);
    }

    public async Task LogoutAsync(string refreshToken, CancellationToken ct)
    {
        var token = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == Hash(refreshToken), ct);
        if (token is not null)
        {
            await RevogarFamiliaAsync(token.FamiliaId, relogio.GetUtcNow().UtcDateTime, ct);
        }
    }

    public async Task<ResultadoAuth<SessaoAutenticada>> TrocarSenhaAsync(
        Guid usuarioId, string senhaAtual, string novaSenha, CancellationToken ct)
    {
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Id == usuarioId && u.Ativo, ct);
        if (usuario is null || hasher.VerifyHashedPassword(usuario, usuario.SenhaHash, senhaAtual) == PasswordVerificationResult.Failed)
        {
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.CredenciaisInvalidas);
        }

        if (!PoliticaDeSenha.Atende(novaSenha, usuario.Login))
        {
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.SenhaFraca);
        }

        usuario.SenhaHash = hasher.HashPassword(usuario, novaSenha);
        usuario.DeveTrocarSenha = false;

        // Todas as sessões antigas deixam de valer.
        var agora = relogio.GetUtcNow().UtcDateTime;
        foreach (var antigo in await db.RefreshTokens.Where(t => t.UsuarioId == usuarioId && t.RevogadoEm == null).ToListAsync(ct))
        {
            antigo.RevogadoEm = agora;
        }

        var sessao = await CriarSessaoAsync(usuario, null, Guid.NewGuid(), ct);
        return Resultado.Ok(sessao);
    }

    public async Task<ResultadoAuth<SessaoAutenticada>> TrocarEmpresaAsync(Guid usuarioId, Guid empresaId, CancellationToken ct)
    {
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Id == usuarioId && u.Ativo, ct);
        var permitida = usuario is not null && await db.UsuariosEmpresas
            .AnyAsync(v => v.UsuarioId == usuarioId && v.EmpresaId == empresaId && v.Empresa.Ativa, ct);

        if (usuario is null || !permitida)
        {
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.EmpresaNaoPermitida);
        }

        var sessao = await CriarSessaoAsync(usuario, empresaId, Guid.NewGuid(), ct);
        return Resultado.Ok(sessao);
    }

    private async Task<SessaoAutenticada> CriarSessaoAsync(
        Usuario usuario, Guid? empresaPedida, Guid familiaId, CancellationToken ct, RefreshToken? anterior = null)
    {
        var empresas = await db.UsuariosEmpresas
            .Where(v => v.UsuarioId == usuario.Id && v.Empresa.Ativa)
            .OrderBy(v => v.Empresa.Nome)
            .Select(v => new EmpresaResumo(v.EmpresaId, v.Empresa.Nome))
            .ToListAsync(ct);

        Guid? empresaAtiva = empresaPedida is { } pedida && empresas.Any(e => e.Id == pedida)
            ? pedida
            : empresas.Count == 1 ? empresas[0].Id : null;

        var agora = relogio.GetUtcNow().UtcDateTime;
        var refresh = NovoTokenAleatorio();
        var novo = new RefreshToken
        {
            UsuarioId = usuario.Id,
            FamiliaId = familiaId,
            TokenHash = Hash(refresh),
            ExpiraEm = agora.AddDays(Jwt.RefreshDias),
            EmpresaAtivaId = empresaAtiva,
        };
        db.RefreshTokens.Add(novo);
        if (anterior is not null)
        {
            anterior.SubstituidoPorId = novo.Id;
        }

        await db.SaveChangesAsync(ct);

        return new SessaoAutenticada(
            GerarAccessToken(usuario, empresaAtiva, agora),
            refresh,
            Jwt.AccessMinutos * 60,
            usuario.DeveTrocarSenha,
            usuario.Nome,
            usuario.Login,
            empresaAtiva,
            empresas);
    }

    private string GerarAccessToken(Usuario usuario, Guid? empresaId, DateTime agora)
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

        if (empresaId is { } empresa)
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

    private async Task RevogarFamiliaAsync(Guid familiaId, DateTime agora, CancellationToken ct)
    {
        foreach (var token in await db.RefreshTokens.Where(t => t.FamiliaId == familiaId && t.RevogadoEm == null).ToListAsync(ct))
        {
            token.RevogadoEm = agora;
        }

        await db.SaveChangesAsync(ct);
    }

    private static string NovoTokenAleatorio() => Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token)));
}
