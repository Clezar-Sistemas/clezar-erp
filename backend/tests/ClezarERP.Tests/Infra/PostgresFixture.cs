using ClezarERP.Application.Abstractions;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

namespace ClezarERP.Tests.Infra;

/// <summary>
/// Postgres real em container, com migrations aplicadas pelo superusuário e a aplicação
/// conectando com o papel <c>clezar_app</c> (sem BYPASSRLS), como em produção.
/// </summary>
public sealed class PostgresFixture : IAsyncLifetime
{
    private const string SenhaApp = "app-teste";

    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public string ConnectionString => _container.GetConnectionString();

    public string ConnectionStringApp => new NpgsqlConnectionStringBuilder(ConnectionString)
    {
        Username = RowLevelSecurity.PapelDaAplicacao,
        Password = SenhaApp,
    }.ConnectionString;

    public async Task InitializeAsync()
    {
        await _container.StartAsync();
        await using var context = CriarContexto();
        await context.Database.MigrateAsync();

        await context.Database.ExecuteSqlRawAsync($"""
            CREATE ROLE {RowLevelSecurity.PapelDaAplicacao} LOGIN PASSWORD '{SenhaApp}' NOSUPERUSER NOBYPASSRLS;
            GRANT USAGE ON SCHEMA public TO {RowLevelSecurity.PapelDaAplicacao};
            CREATE TABLE anotacoes (
                id uuid PRIMARY KEY,
                empresa_id uuid NOT NULL,
                texto text NOT NULL,
                criado_em timestamptz NOT NULL,
                atualizado_em timestamptz NOT NULL
            );
            {RowLevelSecurity.Aplicar("anotacoes")}
            GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {RowLevelSecurity.PapelDaAplicacao};
            """);
    }

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();

    /// <summary>Superusuário, sem RLS. Só para cadastros sem tenant e preparação.</summary>
    public ClezarDbContext CriarContexto() =>
        new(new DbContextOptionsBuilder<ClezarDbContext>()
            .UseNpgsql(ConnectionString, b => b.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
            .UseSnakeCaseNamingConvention()
            .Options, new TenantFixo());

    /// <summary>Contexto como a aplicação o usa: papel sem BYPASSRLS, filtro global e variável de sessão.</summary>
    public TesteDbContext CriarContextoDaEmpresa(Guid? empresaId)
    {
        var tenant = new TenantFixo(empresaId);
        return new TesteDbContext(
            new DbContextOptionsBuilder<TesteDbContext>()
                .UseNpgsql(ConnectionStringApp)
                .UseSnakeCaseNamingConvention()
                .AddInterceptors(new TenantConnectionInterceptor(tenant))
                .Options,
            tenant);
    }
}

[CollectionDefinition(Nome)]
public sealed class PostgresCollection : ICollectionFixture<PostgresFixture>
{
    public const string Nome = "postgres";
}
