using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;
using Testcontainers.PostgreSql;

namespace ClezarERP.Tests.Infra;

/// <summary>Postgres real em container, com migrations aplicadas, compartilhado entre os testes da coleção.</summary>
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public string ConnectionString => _container.GetConnectionString();

    public async Task InitializeAsync()
    {
        await _container.StartAsync();
        await using var context = CriarContexto();
        await context.Database.MigrateAsync();
    }

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();

    public ClezarDbContext CriarContexto() =>
        new(new DbContextOptionsBuilder<ClezarDbContext>()
            .UseNpgsql(ConnectionString, b => b.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
            .UseSnakeCaseNamingConvention()
            .Options);
}

[CollectionDefinition(Nome)]
public sealed class PostgresCollection : ICollectionFixture<PostgresFixture>
{
    public const string Nome = "postgres";
}
