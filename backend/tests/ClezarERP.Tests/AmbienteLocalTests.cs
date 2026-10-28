using ClezarERP.Api.Desenvolvimento;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Testcontainers.PostgreSql;

namespace ClezarERP.Tests;

/// <summary>O preparo do ambiente local (F5) em um Postgres realmente vazio, como o container novo de quem acabou de clonar.</summary>
public sealed class AmbienteLocalTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public Task InitializeAsync() => _container.StartAsync();

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();

    private OpcoesDeDesenvolvimento Opcoes(string banco = "clezar_local") => new()
    {
        Preparar = true,
        ConexaoDono = new NpgsqlConnectionStringBuilder(_container.GetConnectionString()) { Database = banco }.ConnectionString,
        SenhaDoPapelDaApi = "dev-app",
    };

    private static async Task<T> EscalarAsync<T>(string conexao, string sql, string? empresa = null)
    {
        await using var c = new NpgsqlConnection(conexao);
        await c.OpenAsync();
        if (empresa is not null)
        {
            await using var define = new NpgsqlCommand("select set_config('app.empresa_id', @e, false)", c);
            define.Parameters.AddWithValue("e", empresa);
            await define.ExecuteNonQueryAsync();
        }

        await using var comando = new NpgsqlCommand(sql, c);
        return (T)Convert.ChangeType((await comando.ExecuteScalarAsync())!, typeof(T), System.Globalization.CultureInfo.InvariantCulture);
    }

    private string ComoDono(string banco = "clezar_local") => Opcoes(banco).ConexaoDono;

    private string ComoApi(string banco = "clezar_local") => new NpgsqlConnectionStringBuilder(Opcoes(banco).ConexaoDono)
    {
        Username = "clezar_app",
        Password = "dev-app",
    }.ConnectionString;

    [Fact]
    public async Task Banco_vazio_vira_ambiente_pronto_com_papel_sem_privilegios_e_dados_de_exemplo()
    {
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);

        Assert.Equal(1, await EscalarAsync<int>(ComoDono(), "select count(*) from pg_database where datname = 'clezar_local'"));
        Assert.Equal(0, await EscalarAsync<int>(ComoDono(), "select count(*) from pg_roles where rolname = 'clezar_app' and (rolsuper or rolbypassrls)"));
        Assert.True(await EscalarAsync<int>(ComoDono(), "select count(*) from pg_tables where schemaname = 'public'") >= 9);
        Assert.Equal(2, await EscalarAsync<int>(ComoDono(), "select count(*) from empresas"));
        Assert.Equal(3, await EscalarAsync<int>(ComoDono(), "select count(*) from usuarios"));
        Assert.Equal(25, await EscalarAsync<int>(ComoDono(), "select count(*) from clientes"));
    }

    [Fact]
    public async Task Rodar_de_novo_nao_duplica_nada()
    {
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);

        Assert.Equal(2, await EscalarAsync<int>(ComoDono(), "select count(*) from empresas"));
        Assert.Equal(3, await EscalarAsync<int>(ComoDono(), "select count(*) from usuarios"));
        Assert.Equal(25, await EscalarAsync<int>(ComoDono(), "select count(*) from clientes"));
    }

    [Fact]
    public async Task Usuarios_de_exemplo_entram_com_a_senha_do_readme_sem_troca_obrigatoria()
    {
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);
        var hasher = new PasswordHasher<Usuario>();

        async Task<(string Hash, bool Troca, bool Admin)> Ler(string login)
        {
            await using var c = new NpgsqlConnection(ComoDono());
            await c.OpenAsync();
            await using var cmd = new NpgsqlCommand("select senha_hash, deve_trocar_senha, administrador_global from usuarios where login = @l", c);
            cmd.Parameters.AddWithValue("l", login);
            await using var r = await cmd.ExecuteReaderAsync();
            Assert.True(await r.ReadAsync());
            return (r.GetString(0), r.GetBoolean(1), r.GetBoolean(2));
        }

        var ana = await Ler(AmbienteLocal.UsuarioDeExemplo);
        var admin = await Ler(AmbienteLocal.AdministradorDeExemplo);

        Assert.NotEqual(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(new Usuario(), ana.Hash, AmbienteLocal.SenhaDeExemplo));
        Assert.NotEqual(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(new Usuario(), admin.Hash, AmbienteLocal.SenhaDoAdministradorDeExemplo));
        Assert.False(ana.Troca);
        Assert.False(ana.Admin);
        Assert.True(admin.Admin);
    }

    [Fact]
    public async Task Papel_da_api_respeita_o_isolamento_entre_empresas_mesmo_no_ambiente_local()
    {
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);
        var a = (await EscalarAsync<Guid>(ComoDono(), $"select id from empresas where nome = '{AmbienteLocal.EmpresaA}'")).ToString();
        var b = (await EscalarAsync<Guid>(ComoDono(), $"select id from empresas where nome = '{AmbienteLocal.EmpresaB}'")).ToString();

        Assert.Equal(0, await EscalarAsync<int>(ComoApi(), "select count(*) from clientes")); // sem empresa na sessão
        Assert.Equal(25, await EscalarAsync<int>(ComoApi(), "select count(*) from clientes", a));
        Assert.Equal(0, await EscalarAsync<int>(ComoApi(), "select count(*) from clientes", b));
    }

    [Fact]
    public async Task Clientes_de_exemplo_tem_documentos_validos_e_distintos_e_cinco_revendedoras()
    {
        await AmbienteLocal.PrepararAsync(Opcoes(), NullLogger.Instance);
        var documentos = new List<string>();
        await using var c = new NpgsqlConnection(ComoDono());
        await c.OpenAsync();
        await using var cmd = new NpgsqlCommand("select documento from clientes where documento is not null", c);
        await using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            documentos.Add(r.GetString(0));
        }

        Assert.NotEmpty(documentos);
        Assert.All(documentos, d => Assert.True(Documentos.CpfValido(d), d));
        Assert.Equal(documentos.Count, documentos.Distinct().Count());
        Assert.Equal(5, await EscalarAsync<int>(ComoDono(), "select count(*) from clientes where eh_revendedora"));
    }

    [Fact]
    public async Task Senha_do_papel_com_aspas_e_recusada_antes_de_tocar_no_banco()
    {
        var opcoes = Opcoes();
        opcoes.SenhaDoPapelDaApi = "x'; drop table empresas; --";

        await Assert.ThrowsAsync<InvalidOperationException>(() => AmbienteLocal.PrepararAsync(opcoes, NullLogger.Instance));
    }

    [Fact]
    public async Task Sem_dados_de_exemplo_so_prepara_o_banco()
    {
        var opcoes = Opcoes("clezar_vazio");
        opcoes.DadosDeExemplo = false;

        await AmbienteLocal.PrepararAsync(opcoes, NullLogger.Instance);

        Assert.Equal(0, await EscalarAsync<int>(ComoDono("clezar_vazio"), "select count(*) from empresas"));
    }
}
