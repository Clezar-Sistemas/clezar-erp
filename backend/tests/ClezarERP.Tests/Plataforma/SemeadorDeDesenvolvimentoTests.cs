using ClezarERP.Api.Infraestrutura.Desenvolvimento;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Entities.Identidade;
using ClezarERP.Infra.Data;
using ClezarERP.Tests.Infra;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Testcontainers.PostgreSql;

namespace ClezarERP.Tests.Plataforma;

/// <summary>O seeder de desenvolvimento num Postgres vazio, com a configuração real do appsettings.Development.json.</summary>
public sealed class SemeadorDeDesenvolvimentoTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public async Task InitializeAsync()
    {
        await _container.StartAsync();
        await using var contexto = new ClezarDbContext(
            new DbContextOptionsBuilder<ClezarDbContext>()
                .UseNpgsql(_container.GetConnectionString(), b => b.MigrationsAssembly(typeof(ClezarDbContext).Assembly.FullName))
                .UseSnakeCaseNamingConvention()
                .Options,
            new TenantFixo());
        await contexto.Database.MigrateAsync();
    }

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();

    /// <summary>A seção "Semente" como a API a lê em Development.</summary>
    private static OpcoesDeSemente OpcoesDoAppsettings()
    {
        var pasta = new DirectoryInfo(AppContext.BaseDirectory);
        while (pasta is not null && !File.Exists(Path.Combine(pasta.FullName, "src", "ClezarERP.Api", "appsettings.Development.json")))
        {
            pasta = pasta.Parent;
        }

        Assert.NotNull(pasta);
        return new ConfigurationBuilder()
            .AddJsonFile(Path.Combine(pasta.FullName, "src", "ClezarERP.Api", "appsettings.Development.json"))
            .Build()
            .GetSection("Semente")
            .Get<OpcoesDeSemente>()!;
    }

    private Task SemearAsync(OpcoesDeSemente? opcoes = null) =>
        SemeadorDeDesenvolvimento.SemearAsync(_container.GetConnectionString(), opcoes ?? OpcoesDoAppsettings(), NullLogger.Instance);

    private async Task<T> EscalarAsync<T>(string sql)
    {
        await using var c = new NpgsqlConnection(_container.GetConnectionString());
        await c.OpenAsync();
        await using var comando = new NpgsqlCommand(sql, c);
        return (T)Convert.ChangeType((await comando.ExecuteScalarAsync())!, typeof(T), System.Globalization.CultureInfo.InvariantCulture);
    }

    [Fact]
    public async Task Cria_empresas_usuarios_e_clientes_conforme_a_configuracao()
    {
        var opcoes = OpcoesDoAppsettings();
        await SemearAsync(opcoes);

        Assert.Equal(opcoes.Empresas.Count, await EscalarAsync<int>("select count(*) from empresas"));
        Assert.Equal(opcoes.Usuarios.Count, await EscalarAsync<int>("select count(*) from usuarios"));
        Assert.Equal(opcoes.ClientesPorEmpresa.Values.Sum(), await EscalarAsync<int>("select count(*) from clientes"));
    }

    [Fact]
    public async Task Cria_produtos_de_exemplo_cada_um_com_um_sku_por_tamanho_da_grade()
    {
        var opcoes = OpcoesDoAppsettings();
        await SemearAsync(opcoes);

        Assert.Equal(opcoes.ProdutosPorEmpresa.Values.Sum(), await EscalarAsync<int>("select count(*) from produtos"));
        // Nenhum produto fica sem SKU, e o total de SKUs é o de tamanhos das grades dos produtos.
        Assert.Equal(0, await EscalarAsync<int>("select count(*) from produtos p where not exists (select 1 from skus s where s.produto_id = p.id)"));
        Assert.Equal(
            await EscalarAsync<int>("select count(*) from produtos p join tamanhos t on t.grade_id = p.grade_id"),
            await EscalarAsync<int>("select count(*) from skus"));
    }

    [Fact]
    public async Task Rodar_de_novo_nao_duplica_nada()
    {
        await SemearAsync();
        await SemearAsync();

        var opcoes = OpcoesDoAppsettings();
        Assert.Equal(opcoes.Empresas.Count, await EscalarAsync<int>("select count(*) from empresas"));
        Assert.Equal(opcoes.Usuarios.Count, await EscalarAsync<int>("select count(*) from usuarios"));
        Assert.Equal(opcoes.ClientesPorEmpresa.Values.Sum(), await EscalarAsync<int>("select count(*) from clientes"));
    }

    [Fact]
    public async Task Usuarios_entram_com_a_senha_da_configuracao_sem_troca_obrigatoria_e_com_as_empresas_certas()
    {
        var opcoes = OpcoesDoAppsettings();
        await SemearAsync(opcoes);
        var hasher = new PasswordHasher<Usuario>();

        foreach (var esperado in opcoes.Usuarios)
        {
            await using var c = new NpgsqlConnection(_container.GetConnectionString());
            await c.OpenAsync();
            await using var cmd = new NpgsqlCommand(
                "select senha_hash, deve_trocar_senha, administrador_global, (select count(*) from usuarios_empresas ue where ue.usuario_id = u.id) from usuarios u where login = @l", c);
            cmd.Parameters.AddWithValue("l", esperado.Login);
            await using var r = await cmd.ExecuteReaderAsync();
            Assert.True(await r.ReadAsync(), esperado.Login);

            Assert.NotEqual(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(new Usuario(), r.GetString(0), esperado.Senha));
            Assert.False(r.GetBoolean(1));
            Assert.Equal(esperado.AdministradorGlobal, r.GetBoolean(2));
            Assert.Equal(esperado.Empresas.Count, r.GetInt32(3));
        }
    }

    [Fact]
    public async Task Clientes_gerados_tem_cpf_valido_e_distinto_e_sempre_os_mesmos()
    {
        var primeiros = SemeadorDeDesenvolvimento.ClientesDeExemplo(40);
        var segundos = SemeadorDeDesenvolvimento.ClientesDeExemplo(40);

        var documentos = primeiros.Where(c => c.Documento is not null).Select(c => c.Documento!).ToList();
        Assert.NotEmpty(documentos);
        Assert.All(documentos, d => Assert.True(Documentos.CpfValido(d), d));
        Assert.Equal(documentos.Count, documentos.Distinct().Count());
        Assert.Equal(primeiros.Select(c => c.Nome), segundos.Select(c => c.Nome));
        await Task.CompletedTask;
    }

    [Fact]
    public void Revendedores_gerados_tem_cpf_valido_e_distinto_e_sempre_os_mesmos()
    {
        var primeiros = SemeadorDeDesenvolvimento.RevendedoresDeExemplo(6);
        var segundos = SemeadorDeDesenvolvimento.RevendedoresDeExemplo(6);

        Assert.Equal(6, primeiros.Count);
        Assert.All(primeiros, r => Assert.True(Documentos.CpfValido(r.Documento!), r.Documento));
        Assert.Equal(6, primeiros.Select(r => r.Documento).Distinct().Count());
        Assert.Equal(primeiros.Select(r => r.Nome), segundos.Select(r => r.Nome));
    }

    [Fact]
    public void Fornecedores_gerados_tem_cnpj_valido_e_distinto_e_sempre_os_mesmos()
    {
        var primeiros = SemeadorDeDesenvolvimento.FornecedoresDeExemplo(6);
        var segundos = SemeadorDeDesenvolvimento.FornecedoresDeExemplo(6);

        Assert.Equal(6, primeiros.Count);
        Assert.All(primeiros, f => Assert.True(Documentos.CnpjValido(f.Documento!), f.Documento));
        Assert.Equal(6, primeiros.Select(f => f.Documento).Distinct().Count());
        Assert.Equal(primeiros.Select(f => f.Nome), segundos.Select(f => f.Nome));
    }

    [Fact]
    public async Task Empresa_que_ja_tem_clientes_nao_recebe_mais()
    {
        await SemearAsync();
        var antes = await EscalarAsync<int>("select count(*) from clientes");

        var opcoes = OpcoesDoAppsettings();
        foreach (var chave in opcoes.ClientesPorEmpresa.Keys.ToList())
        {
            opcoes.ClientesPorEmpresa[chave] = 99;
        }

        await SemearAsync(opcoes);

        Assert.Equal(antes, await EscalarAsync<int>("select count(*) from clientes"));
    }
}
