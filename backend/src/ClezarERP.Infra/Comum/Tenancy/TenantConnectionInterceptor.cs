using System.Data.Common;
using ClezarERP.Application.Comum.Abstractions;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace ClezarERP.Infra.Comum.Tenancy;

/// <summary>Publica a empresa atual na sessão do Postgres para que o RLS filtre pelo banco.</summary>
public sealed class TenantConnectionInterceptor(ITenantContext tenant) : DbConnectionInterceptor
{
    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        ArgumentNullException.ThrowIfNull(connection);
        using var command = Criar(connection);
        command.ExecuteNonQuery();
    }

    public override async Task ConnectionOpenedAsync(
        DbConnection connection, ConnectionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(connection);
        await using var command = Criar(connection);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private DbCommand Criar(DbConnection connection)
    {
        var command = connection.CreateCommand();
        command.CommandText = $"select set_config('{RowLevelSecurity.Variavel}', @valor, false)";
        var parametro = command.CreateParameter();
        parametro.ParameterName = "valor";
        parametro.Value = tenant.EmpresaId?.ToString() ?? "";
        command.Parameters.Add(parametro);
        return command;
    }
}
