using ClezarERP.Api.Infraestrutura.Manutencao;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Services.Plataforma;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace ClezarERP.Tests.Plataforma;

[Collection(PostgresCollection.Nome)]
public sealed class FaxinaPeriodicaTests(PostgresFixture postgres)
{
    private static IdempotencyRecord Registro(Guid? empresa, TimeSpan idade) => new()
    {
        UsuarioId = Guid.NewGuid(),
        EmpresaId = empresa,
        Chave = Guid.NewGuid().ToString("N"),
        HashRequisicao = "h",
        CriadoEm = DateTime.UtcNow - idade,
    };

    [Fact]
    public async Task Apaga_idempotencia_antiga_de_cada_empresa_e_do_sistema_e_deixa_a_recente()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(api);
        using var admin = await cenario.AdminAsync();
        var empresaA = await cenario.CriarEmpresaAsync(admin);
        var empresaB = await cenario.CriarEmpresaAsync(admin);

        var velhoA = Registro(empresaA, TimeSpan.FromDays(3));
        var novoA = Registro(empresaA, TimeSpan.FromHours(1));
        var velhoB = Registro(empresaB, TimeSpan.FromDays(3));
        var velhoSistema = Registro(null, TimeSpan.FromDays(3));
        foreach (var (empresa, registros) in new (Guid?, IdempotencyRecord[])[] { (empresaA, [velhoA, novoA]), (empresaB, [velhoB]), (null, [velhoSistema]) })
        {
            await using var db = postgres.CriarContextoDaEmpresa(empresa);
            db.IdempotencyRecords.AddRange(registros);
            await db.SaveChangesAsync();
        }

        var faxina = new FaxinaPeriodica(api.Services.GetRequiredService<IServiceScopeFactory>(), NullLogger<FaxinaPeriodica>.Instance);
        var (apagadosIdempotencia, _) = await faxina.LimparTudoAsync(CancellationToken.None);

        Assert.True(apagadosIdempotencia >= 3);
        await using (var a = postgres.CriarContextoDaEmpresa(empresaA))
        {
            Assert.False(await a.IdempotencyRecords.AnyAsync(r => r.Id == velhoA.Id));
            Assert.True(await a.IdempotencyRecords.AnyAsync(r => r.Id == novoA.Id));
        }

        await using (var b = postgres.CriarContextoDaEmpresa(empresaB))
        {
            Assert.False(await b.IdempotencyRecords.AnyAsync(r => r.Id == velhoB.Id));
        }

        await using var sistema = postgres.CriarContextoDaEmpresa(null);
        Assert.False(await sistema.IdempotencyRecords.AnyAsync(r => r.Id == velhoSistema.Id));
    }

    [Fact]
    public async Task Apaga_so_refresh_token_vencido_ha_mais_que_a_folga()
    {
        await using var api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(api);
        using var admin = await cenario.AdminAsync();

        await using var db = postgres.CriarContextoDaEmpresa(null);
        var usuarioId = (await db.Usuarios.FirstAsync(u => u.Login == ApiFactory.AdminLogin)).Id;
        RefreshToken Token(TimeSpan vencidoHa) => new()
        {
            UsuarioId = usuarioId,
            FamiliaId = Guid.NewGuid(),
            TokenHash = Guid.NewGuid().ToString("N"),
            ExpiraEm = DateTime.UtcNow - vencidoHa,
        };

        var antigo = Token(LimpezaDeRegistros.FolgaDosTokensVencidos + TimeSpan.FromDays(1));
        var recemVencido = Token(TimeSpan.FromDays(1));
        var valido = Token(TimeSpan.FromDays(-5));
        db.RefreshTokens.AddRange(antigo, recemVencido, valido);
        await db.SaveChangesAsync();

        var faxina = new FaxinaPeriodica(api.Services.GetRequiredService<IServiceScopeFactory>(), NullLogger<FaxinaPeriodica>.Instance);
        var (_, apagadosTokens) = await faxina.LimparTudoAsync(CancellationToken.None);

        Assert.True(apagadosTokens >= 1);
        var restantes = await db.RefreshTokens.AsNoTracking().Where(t => new[] { antigo.Id, recemVencido.Id, valido.Id }.Contains(t.Id)).Select(t => t.Id).ToListAsync();
        Assert.DoesNotContain(antigo.Id, restantes);
        Assert.Contains(recemVencido.Id, restantes);
        Assert.Contains(valido.Id, restantes);
    }
}
