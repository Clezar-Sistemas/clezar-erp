using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Identidade;

[Collection(PostgresCollection.Nome)]
public class ModeloEmpresaUsuarioTests(PostgresFixture postgres)
{
    private static Usuario NovoUsuario(string login) => new() { Nome = "Teste", Login = login, SenhaHash = "hash" };

    [Fact]
    public async Task Usuario_pode_pertencer_a_varias_empresas()
    {
        var login = $"multi-{Guid.NewGuid():N}";
        await using (var db = postgres.CriarContexto())
        {
            var usuario = NovoUsuario(login);
            usuario.Empresas.Add(new UsuarioEmpresa { Empresa = new Empresa { Nome = "Empresa A" } });
            usuario.Empresas.Add(new UsuarioEmpresa { Empresa = new Empresa { Nome = "Empresa B" } });
            db.Usuarios.Add(usuario);
            await db.SaveChangesAsync();
        }

        await using var leitura = postgres.CriarContexto();
        var salvo = await leitura.Usuarios.Include(u => u.Empresas).SingleAsync(u => u.Login == login);
        Assert.Equal(2, salvo.Empresas.Count);
    }

    [Fact]
    public async Task Login_duplicado_e_rejeitado()
    {
        var login = $"dup-{Guid.NewGuid():N}";
        await using var db = postgres.CriarContexto();
        db.Usuarios.Add(NovoUsuario(login));
        await db.SaveChangesAsync();

        await using var outro = postgres.CriarContexto();
        outro.Usuarios.Add(NovoUsuario(login));
        await Assert.ThrowsAsync<DbUpdateException>(() => outro.SaveChangesAsync());
    }

    [Fact]
    public async Task Login_com_maiusculas_e_rejeitado_pelo_banco()
    {
        await using var db = postgres.CriarContexto();
        db.Usuarios.Add(NovoUsuario("MAIUSCULO"));
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task Edicoes_concorrentes_geram_conflito()
    {
        var empresa = new Empresa { Nome = "Concorrencia" };
        await using (var db = postgres.CriarContexto())
        {
            db.Empresas.Add(empresa);
            await db.SaveChangesAsync();
        }

        await using var a = postgres.CriarContexto();
        await using var b = postgres.CriarContexto();
        var deA = await a.Empresas.SingleAsync(e => e.Id == empresa.Id);
        var deB = await b.Empresas.SingleAsync(e => e.Id == empresa.Id);

        deA.Nome = "Alterada por A";
        await a.SaveChangesAsync();

        deB.Nome = "Alterada por B";
        await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => b.SaveChangesAsync());
    }
}
