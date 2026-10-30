using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Comum.Tenancy;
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

    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16-alpine").WithCommand("-c", "max_connections=300").Build();

    public string ConnectionString => _container.GetConnectionString();

    public string ConnectionStringApp => new NpgsqlConnectionStringBuilder(ConnectionString)
    {
        Username = RowLevelSecurity.PapelDaAplicacao,
        Password = SenhaApp,
    }.ConnectionString;

    public async Task InitializeAsync()
    {
        await _container.StartAsync();

        // Mesma ordem de produção: papel e privilégios padrão existem antes das migrations,
        // que então ajustam o que for específico (ex.: auditoria imutável).
        await using (var contexto = CriarContexto())
        {
            await contexto.Database.ExecuteSqlRawAsync($"""
                CREATE ROLE {RowLevelSecurity.PapelDaAplicacao} LOGIN PASSWORD '{SenhaApp}' NOSUPERUSER NOBYPASSRLS;
                GRANT USAGE ON SCHEMA public TO {RowLevelSecurity.PapelDaAplicacao};
                ALTER DEFAULT PRIVILEGES IN SCHEMA public
                    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {RowLevelSecurity.PapelDaAplicacao};
                """);
            await contexto.Database.MigrateAsync();
            await contexto.Database.ExecuteSqlRawAsync($"""
                CREATE TABLE anotacoes (
                    id uuid PRIMARY KEY,
                    empresa_id uuid NOT NULL,
                    texto text NOT NULL,
                    categoria text NULL,
                    prioridade int NOT NULL DEFAULT 0,
                    criado_em timestamptz NOT NULL,
                    atualizado_em timestamptz NOT NULL
                );
                {RowLevelSecurity.Aplicar("anotacoes")}
                CREATE TABLE pedidos (
                    id uuid PRIMARY KEY,
                    empresa_id uuid NOT NULL,
                    numero bigint NOT NULL,
                    criado_em timestamptz NOT NULL,
                    atualizado_em timestamptz NOT NULL
                );
                CREATE UNIQUE INDEX ix_pedidos_empresa_id_numero ON pedidos (empresa_id, numero);
                {RowLevelSecurity.Aplicar("pedidos")}
                """);
        }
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
