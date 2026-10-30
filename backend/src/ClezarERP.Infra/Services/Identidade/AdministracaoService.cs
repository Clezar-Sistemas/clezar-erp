using ClezarERP.Application.Identidade.Administracao;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Identidade;

public sealed class AdministracaoService(ClezarDbContext db, IPasswordHasher<Usuario> hasher, TimeProvider relogio)
    : IAdministracaoService
{
    private static readonly MapaDeListagem<Empresa> MapaDeEmpresas = new MapaDeListagem<Empresa>(e => e.Id)
        .Busca(e => e.Nome)
        .Ordenavel("nome", e => e.Nome, padrao: true)
        .Ordenavel("criadoEm", e => e.CriadoEm)
        .FiltroTexto("nome", e => e.Nome)
        .FiltroIgual("ativa", e => e.Ativa, Booleano);

    private static readonly MapaDeListagem<Usuario> MapaDeUsuarios = new MapaDeListagem<Usuario>(u => u.Id)
        .Busca(u => u.Nome, u => u.Login)
        .Ordenavel("nome", u => u.Nome, padrao: true)
        .Ordenavel("login", u => u.Login)
        .Ordenavel("criadoEm", u => u.CriadoEm)
        .FiltroTexto("nome", u => u.Nome)
        .FiltroTexto("login", u => u.Login)
        .FiltroIgual("ativo", u => u.Ativo, Booleano)
        .FiltroIgual("administrador", u => u.AdministradorGlobal, Booleano);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public Task<PaginaDeResultado<EmpresaDto>> ListarEmpresasAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Empresas.AsNoTracking().ListarAsync(MapaDeEmpresas, parametros, e => new EmpresaDto(e.Id, e.Nome, e.Ativa), ct);

    public async Task<EmpresaDto> CriarEmpresaAsync(string nome, CancellationToken ct)
    {
        var empresa = new Empresa { Nome = nome.Trim() };
        db.Empresas.Add(empresa);
        await db.SaveChangesAsync(ct);
        return new EmpresaDto(empresa.Id, empresa.Nome, empresa.Ativa);
    }

    public async Task<ResultadoAdmin<EmpresaDto>> AtualizarEmpresaAsync(Guid id, string nome, bool ativa, CancellationToken ct)
    {
        var empresa = await db.Empresas.SingleOrDefaultAsync(e => e.Id == id, ct);
        if (empresa is null)
        {
            return ResultadoAdmin.Erro<EmpresaDto>(FalhaAdmin.NaoEncontrado);
        }

        empresa.Nome = nome.Trim();
        empresa.Ativa = ativa;
        await db.SaveChangesAsync(ct);
        return ResultadoAdmin.Ok(new EmpresaDto(empresa.Id, empresa.Nome, empresa.Ativa));
    }

    public Task<PaginaDeResultado<UsuarioDto>> ListarUsuariosAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Usuarios.AsNoTracking().ListarAsync(
            MapaDeUsuarios,
            parametros,
            u => new UsuarioDto(u.Id, u.Nome, u.Login, u.Ativo, u.AdministradorGlobal, u.Empresas.Select(v => v.EmpresaId).ToList()),
            ct);

    public async Task<ResultadoAdmin<UsuarioDto>> CriarUsuarioAsync(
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

    public async Task<ResultadoAdmin<UsuarioDto>> AtualizarUsuarioAsync(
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
