using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Tests.Comum;

[Collection(PostgresCollection.Nome)]
public class IsolamentoEntreEmpresasTests(PostgresFixture postgres)
{
    private static readonly Guid EmpresaA = Guid.NewGuid();
    private static readonly Guid EmpresaB = Guid.NewGuid();

    private async Task<string> GravarComoAsync(Guid empresa, string prefixo)
    {
        var texto = $"{prefixo}-{Guid.NewGuid():N}";
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        db.Anotacoes.Add(new Anotacao { Texto = texto });
        await db.SaveChangesAsync();
        return texto;
    }

    [Fact]
    public async Task Cada_empresa_le_apenas_os_proprios_dados()
    {
        var deA = await GravarComoAsync(EmpresaA, "a");
        var deB = await GravarComoAsync(EmpresaB, "b");

        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);
        await using var b = postgres.CriarContextoDaEmpresa(EmpresaB);

        var textosA = await a.Anotacoes.Select(x => x.Texto).ToListAsync();
        var textosB = await b.Anotacoes.Select(x => x.Texto).ToListAsync();

        Assert.Contains(deA, textosA);
        Assert.DoesNotContain(deB, textosA);
        Assert.Contains(deB, textosB);
        Assert.DoesNotContain(deA, textosB);
    }

    [Fact]
    public async Task Sem_empresa_na_sessao_nada_e_visivel()
    {
        await GravarComoAsync(EmpresaA, "a");

        await using var semEmpresa = postgres.CriarContextoDaEmpresa(null);

        Assert.Empty(await semEmpresa.Anotacoes.ToListAsync());
    }

    [Fact]
    public async Task Gravar_sem_empresa_na_sessao_e_proibido()
    {
        await using var semEmpresa = postgres.CriarContextoDaEmpresa(null);
        semEmpresa.Anotacoes.Add(new Anotacao { Texto = "x" });

        await Assert.ThrowsAsync<InvalidOperationException>(() => semEmpresa.SaveChangesAsync());
    }

    [Fact]
    public async Task Empresa_e_preenchida_automaticamente_ao_gravar()
    {
        var texto = await GravarComoAsync(EmpresaA, "auto");

        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);
        var salvo = await a.Anotacoes.SingleAsync(x => x.Texto == texto);

        Assert.Equal(EmpresaA, salvo.EmpresaId);
    }

    [Fact]
    public async Task Gravar_dado_de_outra_empresa_e_proibido_pela_aplicacao()
    {
        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);
        a.Anotacoes.Add(new Anotacao { Texto = "intruso", EmpresaId = EmpresaB });

        await Assert.ThrowsAsync<InvalidOperationException>(() => a.SaveChangesAsync());
    }

    [Fact]
    public async Task Banco_bloqueia_mesmo_se_o_filtro_da_aplicacao_for_burlado()
    {
        var deB = await GravarComoAsync(EmpresaB, "b");

        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);
        var textos = await a.Anotacoes.IgnoreQueryFilters().Select(x => x.Texto).ToListAsync();

        Assert.DoesNotContain(deB, textos);
    }

    [Fact]
    public async Task Banco_recusa_insert_de_outra_empresa_via_sql_direto()
    {
        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);

        var erro = await Assert.ThrowsAsync<PostgresException>(() => a.Database.ExecuteSqlRawAsync(
            $"insert into anotacoes (id, empresa_id, texto, criado_em, atualizado_em) values ('{Guid.NewGuid()}', '{EmpresaB}', 'x', now(), now())"));

        Assert.Equal("42501", erro.SqlState);
    }

    [Fact]
    public async Task Update_e_delete_via_sql_direto_nao_alcancam_outra_empresa()
    {
        var deB = await GravarComoAsync(EmpresaB, "b");

        await using var a = postgres.CriarContextoDaEmpresa(EmpresaA);
        var alteradas = await a.Database.ExecuteSqlRawAsync($"update anotacoes set texto = 'hack' where texto = '{deB}'");
        var apagadas = await a.Database.ExecuteSqlRawAsync($"delete from anotacoes where texto = '{deB}'");

        Assert.Equal(0, alteradas);
        Assert.Equal(0, apagadas);

        await using var b = postgres.CriarContextoDaEmpresa(EmpresaB);
        Assert.True(await b.Anotacoes.AnyAsync(x => x.Texto == deB));
    }

    [Fact]
    public async Task Conexao_sem_variavel_de_sessao_nao_ve_nada()
    {
        await GravarComoAsync(EmpresaA, "a");

        await using var conexao = new NpgsqlConnection(postgres.ConnectionStringApp);
        await conexao.OpenAsync();
        await using var comando = new NpgsqlCommand("select count(*) from anotacoes", conexao);

        Assert.Equal(0L, await comando.ExecuteScalarAsync());
    }

    [Fact]
    public async Task Toda_tabela_com_empresa_id_tem_rls_forcado()
    {
        await using var conexao = new NpgsqlConnection(postgres.ConnectionString);
        await conexao.OpenAsync();
        await using var comando = new NpgsqlCommand("""
            select c.relname
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
            join pg_attribute a on a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped
            where c.relkind = 'r'
              and c.relname <> 'usuarios_empresas'
              and not (c.relrowsecurity and c.relforcerowsecurity)
            """, conexao);

        var semRls = new List<string>();
        await using var leitor = await comando.ExecuteReaderAsync();
        while (await leitor.ReadAsync())
        {
            semRls.Add(leitor.GetString(0));
        }

        Assert.Empty(semRls);
    }
}
