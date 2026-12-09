using ClezarERP.Infra.Data;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Testcontainers.PostgreSql;

namespace ClezarERP.Tests.Plataforma;

/// <summary>
/// O arquivo de dados de exemplo (infra/db/exemplo.sql, para desenvolvimento e homologação) tem que carregar sobre o schema ATUAL.
/// Se este teste falha depois de uma migration, o arquivo envelheceu: refaça com scripts/gerar-exemplo.sh.
/// </summary>
public sealed class DadosDeExemploTests : IAsyncLifetime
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

    public async Task DisposeAsync() => await _container.DisposeAsync();

    [Fact]
    public async Task Carrega_sobre_o_schema_atual_com_varias_empresas_e_dados_de_todos_os_modulos()
    {
        var resultado = await _container.ExecScriptAsync(await File.ReadAllTextAsync(CaminhoDoArquivo()));
        Assert.True(resultado.ExitCode == 0, resultado.Stderr);

        Assert.True(await Contar("empresas") >= 4);
        Assert.True(await Contar("usuarios") >= 6);
        foreach (var tabela in new[] { "clientes", "revendedores", "fornecedores", "produtos", "skus", "selos", "produto_selos", "vendas", "compras", "encomendas", "fichas", "contas_a_receber", "contas_a_pagar", "baixas_de_receber", "movimentacoes_estoque" })
        {
            Assert.True(await Contar(tabela) > 0, $"A tabela {tabela} ficou vazia no exemplo.");
        }

        // Fotos por endereço direto, e todo produto com a principal (ordem 0).
        Assert.Equal(0, await Contar("produtos p where not exists (select 1 from produto_imagens i where i.produto_id = p.id and i.ordem = 0)"));
        Assert.Equal(0, await Contar("produto_imagens where chave not like 'https://%'"));
    }

    private async Task<long> Contar(string de)
    {
        await using var conexao = new NpgsqlConnection(_container.GetConnectionString());
        await conexao.OpenAsync();
        await using var comando = new NpgsqlCommand($"select count(*) from {de}", conexao);
        return (long)(await comando.ExecuteScalarAsync())!;
    }

    private static string CaminhoDoArquivo()
    {
        for (var pasta = new DirectoryInfo(AppContext.BaseDirectory); pasta is not null; pasta = pasta.Parent)
        {
            var caminho = Path.Combine(pasta.FullName, "infra", "db", "exemplo.sql");
            if (File.Exists(caminho))
            {
                return caminho;
            }
        }

        throw new FileNotFoundException("infra/db/exemplo.sql não encontrado a partir da pasta dos testes.");
    }
}
