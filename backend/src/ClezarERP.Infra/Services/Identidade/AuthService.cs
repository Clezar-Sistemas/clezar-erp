using System.Security.Cryptography;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace ClezarERP.Infra.Services.Identidade;

public sealed partial class AuthService(
    ClezarDbContext db,
    IPasswordHasher<Usuario> hasher,
    IOptions<JwtOptions> opcoes,
    IEmissorDeToken emissor,
    TimeProvider relogio,
    ILogger<AuthService> log,
    IArmazenamentoDeImagens armazenamento) : IAuthService
{
    /// <summary>
    /// Quanto tempo depois de trocado um refresh token ainda se aceita que ele seja reapresentado. Cobre a resposta que se perdeu na rede:
    /// o cliente repete o pedido com o token antigo, e sem esta janela a sessão inteira cairia. Passada a janela, reuso é roubo.
    /// </summary>
    public static readonly TimeSpan JanelaDeToleranciaDoRefresh = TimeSpan.FromSeconds(30);

    private static readonly Usuario UsuarioFalso = new();

    // Hash calculado uma vez, para gastar o mesmo tempo quando o usuário não existe.
    private readonly string _hashFalso = hasher.HashPassword(UsuarioFalso, Guid.NewGuid().ToString("N"));

    private JwtOptions Jwt => opcoes.Value;

    public async Task<ResultadoAuth<SessaoAutenticada>> LoginAsync(string login, string senha, CancellationToken ct)
    {
        var chave = login.Trim().ToLowerInvariant();
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Login == chave, ct);
        var agora = relogio.GetUtcNow().UtcDateTime;

        if (usuario is null)
        {
            hasher.VerifyHashedPassword(UsuarioFalso, _hashFalso, senha);
            // Sem o login digitado: quem erra de campo costuma colar a senha onde vai o login, e isso não pode ir para o log.
            LoginDeUsuarioInexistente(log);
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.CredenciaisInvalidas);
        }

        var bloqueado = usuario.BloqueadoAte is { } ate && ate > agora;
        var verificacao = hasher.VerifyHashedPassword(usuario, usuario.SenhaHash, senha);
        var confere = verificacao != PasswordVerificationResult.Failed;

        if (bloqueado || !usuario.Ativo || !confere)
        {
            if (!bloqueado && usuario.Ativo)
            {
                BloqueioDeLogin.RegistrarFalha(usuario, agora);
                await db.SaveChangesAsync(ct);
                if (usuario.BloqueadoAte is { } bloqueadoAte)
                {
                    ContaBloqueada(log, usuario.Id, usuario.TentativasFalhas, bloqueadoAte);
                }
            }

            LoginRecusado(log, usuario.Id, bloqueado ? "bloqueado" : !usuario.Ativo ? "inativo" : "senha");

            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.CredenciaisInvalidas);
        }

        usuario.TentativasFalhas = 0;
        usuario.BloqueadoAte = null;
        if (verificacao == PasswordVerificationResult.SuccessRehashNeeded)
        {
            // Hash feito com menos voltas do que a configuração atual: refaz agora, que a senha está em mãos.
            usuario.SenhaHash = hasher.HashPassword(usuario, senha);
        }

        var sessao = await CriarSessaoAsync(usuario, null, Guid.NewGuid(), ct);
        LoginAceito(log, usuario.Id);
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

        // Trocado há pouco (SubstituidoPorId marca a rotação; logout e revogação em massa não o preenchem): é a repetição de um pedido cuja
        // resposta se perdeu, não um roubo. Emite outra sessão na mesma família, sem revogar nada.
        var repeticaoRecente = token is { RevogadoEm: { } revogadoEm, SubstituidoPorId: not null } && agora - revogadoEm <= JanelaDeToleranciaDoRefresh;
        // A família precisa ainda ter um token vivo: depois de um logout (ou de um reuso detectado) todos foram revogados, e o antigo não volta.
        if (repeticaoRecente && token.ExpiraEm > agora && token.Usuario.Ativo
            && await db.RefreshTokens.AnyAsync(t => t.FamiliaId == token.FamiliaId && t.RevogadoEm == null, ct))
        {
            RenovacaoRepetida(log, token.UsuarioId, token.FamiliaId);
            return Resultado.Ok(await CriarSessaoAsync(token.Usuario, token.EmpresaAtivaId, token.FamiliaId, ct));
        }

        if (token.RevogadoEm is not null)
        {
            // Reuso de um token já trocado: a sessão inteira é considerada comprometida.
            await RevogarFamiliaAsync(token.FamiliaId, agora, ct);
            TokenReutilizado(log, token.UsuarioId, token.FamiliaId);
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
        Guid usuarioId, Guid? empresaAtivaId, string senhaAtual, string novaSenha, CancellationToken ct)
    {
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Id == usuarioId && u.Ativo, ct);
        if (usuario is null || hasher.VerifyHashedPassword(usuario, usuario.SenhaHash, senhaAtual) == PasswordVerificationResult.Failed)
        {
            TrocaDeSenhaRecusada(log, usuarioId);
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

        var sessao = await CriarSessaoAsync(usuario, empresaAtivaId, Guid.NewGuid(), ct);
        SenhaTrocada(log, usuarioId);
        return Resultado.Ok(sessao);
    }

    public async Task<ResultadoAuth<SessaoAutenticada>> TrocarEmpresaAsync(Guid usuarioId, Guid empresaId, CancellationToken ct)
    {
        var usuario = await db.Usuarios.SingleOrDefaultAsync(u => u.Id == usuarioId && u.Ativo, ct);
        // O administrador não usa o sistema em si: não entra em empresa nenhuma.
        var permitida = usuario is { AdministradorGlobal: false } && await db.UsuariosEmpresas
            .AnyAsync(v => v.UsuarioId == usuarioId && v.EmpresaId == empresaId && v.Empresa.Ativa, ct);

        if (usuario is null || !permitida)
        {
            EmpresaNegada(log, usuarioId, empresaId);
            return Resultado.Erro<SessaoAutenticada>(FalhaAuth.EmpresaNaoPermitida);
        }

        var sessao = await CriarSessaoAsync(usuario, empresaId, Guid.NewGuid(), ct);
        return Resultado.Ok(sessao);
    }

    private async Task<SessaoAutenticada> CriarSessaoAsync(
        Usuario usuario, Guid? empresaPedida, Guid familiaId, CancellationToken ct, RefreshToken? anterior = null)
    {
        var vinculadas = usuario.AdministradorGlobal
            ? []
            : await db.UsuariosEmpresas
                .Where(v => v.UsuarioId == usuario.Id && v.Empresa.Ativa)
                .OrderBy(v => v.Empresa.Nome)
                .Select(v => new { v.EmpresaId, v.Empresa.Nome, v.Empresa.LogoChave, v.Empresa.Cor })
                .ToListAsync(ct);
        List<EmpresaResumo> empresas = [.. vinculadas.Select(v => new EmpresaResumo(v.EmpresaId, v.Nome, v.LogoChave is null ? null : armazenamento.UrlDe(v.LogoChave), v.Cor))];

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
            emissor.Emitir(usuario, empresaAtiva, agora),
            refresh,
            Jwt.AccessMinutos * 60,
            usuario.DeveTrocarSenha,
            usuario.AdministradorGlobal,
            usuario.Nome,
            usuario.Login,
            empresaAtiva,
            empresas,
            usuario.FotoChave is null ? null : armazenamento.UrlDe(usuario.FotoChave));
    }

    private async Task RevogarFamiliaAsync(Guid familiaId, DateTime agora, CancellationToken ct)
    {
        foreach (var token in await db.RefreshTokens.Where(t => t.FamiliaId == familiaId && t.RevogadoEm == null).ToListAsync(ct))
        {
            token.RevogadoEm = agora;
        }

        await db.SaveChangesAsync(ct);
    }

    [LoggerMessage(EventId = 1001, EventName = "LoginAceito", Level = LogLevel.Information, Message = "Login aceito para o usuário {UsuarioId}.")]
    private static partial void LoginAceito(ILogger log, Guid usuarioId);

    [LoggerMessage(EventId = 1002, EventName = "LoginRecusado", Level = LogLevel.Warning, Message = "Login recusado para o usuário {UsuarioId}: {Motivo}.")]
    private static partial void LoginRecusado(ILogger log, Guid usuarioId, string motivo);

    [LoggerMessage(EventId = 1003, EventName = "LoginDeUsuarioInexistente", Level = LogLevel.Warning, Message = "Login recusado: usuário inexistente.")]
    private static partial void LoginDeUsuarioInexistente(ILogger log);

    [LoggerMessage(EventId = 1004, EventName = "ContaBloqueada", Level = LogLevel.Warning, Message = "Usuário {UsuarioId} bloqueado após {Tentativas} tentativas erradas, até {BloqueadoAte:O}.")]
    private static partial void ContaBloqueada(ILogger log, Guid usuarioId, int tentativas, DateTime bloqueadoAte);

    [LoggerMessage(EventId = 1005, EventName = "TokenReutilizado", Level = LogLevel.Warning, Message = "Refresh token já trocado foi reapresentado: sessão {FamiliaId} do usuário {UsuarioId} revogada.")]
    private static partial void TokenReutilizado(ILogger log, Guid usuarioId, Guid familiaId);

    [LoggerMessage(EventId = 1009, EventName = "RenovacaoRepetida", Level = LogLevel.Information, Message = "Refresh token já trocado reapresentado dentro da janela de tolerância (sessão {FamiliaId}, usuário {UsuarioId}): nova sessão emitida.")]
    private static partial void RenovacaoRepetida(ILogger log, Guid usuarioId, Guid familiaId);

    [LoggerMessage(EventId = 1006, EventName = "SenhaTrocada", Level = LogLevel.Information, Message = "Usuário {UsuarioId} trocou a senha; as outras sessões foram revogadas.")]
    private static partial void SenhaTrocada(ILogger log, Guid usuarioId);

    [LoggerMessage(EventId = 1007, EventName = "TrocaDeSenhaRecusada", Level = LogLevel.Warning, Message = "Troca de senha recusada para o usuário {UsuarioId}: senha atual não confere.")]
    private static partial void TrocaDeSenhaRecusada(ILogger log, Guid usuarioId);

    [LoggerMessage(EventId = 1008, EventName = "EmpresaNegada", Level = LogLevel.Warning, Message = "Usuário {UsuarioId} pediu a empresa {EmpresaId}, que não lhe é permitida.")]
    private static partial void EmpresaNegada(ILogger log, Guid usuarioId, Guid empresaId);

    private static string NovoTokenAleatorio() => Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token)));
}
