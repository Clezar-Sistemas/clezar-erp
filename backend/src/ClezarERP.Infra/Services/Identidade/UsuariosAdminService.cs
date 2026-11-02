using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

public sealed class UsuariosAdminService(ClezarDbContext db, IPasswordHasher<Usuario> hasher, TimeProvider relogio) : IUsuariosAdminService
{
    private static readonly MapaDeListagem<Usuario> Mapa = new MapaDeListagem<Usuario>(u => u.Id)
        .Busca(u => u.Nome, u => u.Login)
        .Ordenavel("nome", u => u.Nome, padrao: true)
        .Ordenavel("login", u => u.Login)
        .Ordenavel("criadoEm", u => u.CriadoEm)
        .FiltroTexto("nome", u => u.Nome)
        .FiltroTexto("login", u => u.Login)
        .FiltroIgual("ativo", u => u.Ativo, ConversoresDeFiltro.Booleano)
        .FiltroIgual("administrador", u => u.AdministradorGlobal, ConversoresDeFiltro.Booleano);

    public Task<PaginaDeResultado<UsuarioDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Usuarios.AsNoTracking().ListarAsync(
            Mapa,
            parametros,
            u => new UsuarioDto(u.Id, u.Nome, u.Login, u.Ativo, u.AdministradorGlobal, u.Empresas.Select(v => v.EmpresaId).ToList()),
            ct);

    public async Task<ResultadoAdmin<UsuarioDto>> CriarAsync(
        string nome, string login, string senhaTemporaria, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct)
    {
        var chave = login.Trim().ToLowerInvariant();
        if (!PoliticaDeSenha.Atende(senhaTemporaria, chave))
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.SenhaFraca);
        }

        if (await db.Usuarios.AnyAsync(u => u.Login == chave, ct))
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.LoginEmUso);
        }

        if (!await EmpresasExistemAsync(empresaIds, ct))
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.EmpresaInvalida);
        }

        var usuario = new Usuario { Nome = nome.Trim(), Login = chave };
        usuario.SenhaHash = hasher.HashPassword(usuario, senhaTemporaria);
        foreach (var empresaId in empresaIds.Distinct())
        {
            usuario.Empresas.Add(new UsuarioEmpresa { EmpresaId = empresaId });
        }

        db.Usuarios.Add(usuario);
        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(Mapear(usuario));
    }

    public async Task<ResultadoAdmin<UsuarioDto>> AtualizarAsync(
        Guid id, string nome, bool ativo, IReadOnlyCollection<Guid> empresaIds, CancellationToken ct)
    {
        var usuario = await db.Usuarios.Include(u => u.Empresas).SingleOrDefaultAsync(u => u.Id == id, ct);
        if (usuario is null)
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.NaoEncontrado);
        }

        if (!await EmpresasExistemAsync(empresaIds, ct))
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.EmpresaInvalida);
        }

        usuario.Nome = nome.Trim();
        usuario.Ativo = ativo;

        var desejadas = empresaIds.Distinct().ToHashSet();
        foreach (var remover in usuario.Empresas.Where(v => !desejadas.Contains(v.EmpresaId)).ToList())
        {
            usuario.Empresas.Remove(remover);
        }

        foreach (var adicionar in desejadas.Where(e => usuario.Empresas.All(v => v.EmpresaId != e)))
        {
            usuario.Empresas.Add(new UsuarioEmpresa { EmpresaId = adicionar });
        }

        if (!ativo)
        {
            await RevogarSessoesAsync(usuario.Id, ct);
        }

        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(Mapear(usuario));
    }

    public async Task<ResultadoAdmin<UsuarioDto>> RedefinirSenhaAsync(Guid id, string senhaTemporaria, CancellationToken ct)
    {
        var usuario = await db.Usuarios.Include(u => u.Empresas).SingleOrDefaultAsync(u => u.Id == id, ct);
        if (usuario is null)
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.NaoEncontrado);
        }

        if (!PoliticaDeSenha.Atende(senhaTemporaria, usuario.Login))
        {
            return ResultadoAdmin.Erro<UsuarioDto>(FalhaAdmin.SenhaFraca);
        }

        usuario.SenhaHash = hasher.HashPassword(usuario, senhaTemporaria);
        usuario.DeveTrocarSenha = true;
        usuario.TentativasFalhas = 0;
        usuario.BloqueadoAte = null;
        await RevogarSessoesAsync(usuario.Id, ct);
        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(Mapear(usuario));
    }

    private async Task<bool> EmpresasExistemAsync(IReadOnlyCollection<Guid> empresaIds, CancellationToken ct)
    {
        var ids = empresaIds.Distinct().ToList();
        return await db.Empresas.CountAsync(e => ids.Contains(e.Id), ct) == ids.Count;
    }

    private async Task RevogarSessoesAsync(Guid usuarioId, CancellationToken ct)
    {
        var agora = relogio.GetUtcNow().UtcDateTime;
        foreach (var token in await db.RefreshTokens.Where(t => t.UsuarioId == usuarioId && t.RevogadoEm == null).ToListAsync(ct))
        {
            token.RevogadoEm = agora;
        }
    }

    private static UsuarioDto Mapear(Usuario u) =>
        new(u.Id, u.Nome, u.Login, u.Ativo, u.AdministradorGlobal, u.Empresas.Select(v => v.EmpresaId).ToList());
}
