using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Plataforma;

/// <summary>Consulta do log de alterações: só da empresa da sessão, com filtros, só leitura e sem segredos.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class AuditoriaTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        var cenario = new Cenario(_api);
        _admin = await cenario.AdminAsync();
        _ana = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
        _bia = await cenario.UsuarioAsync(_admin, await cenario.CriarEmpresaAsync(_admin));
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<string> CriarClienteAsync(HttpClient http, string nome)
    {
        var r = await http.PostAsJsonAsync(U("/api/vendas/clientes"), new { nome });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString()!;
    }

    [Fact]
    public async Task Lista_o_que_a_empresa_fez_com_quem_fez_e_filtra_por_registro_e_acao()
    {
        var id = await CriarClienteAsync(_ana, "Cliente auditado");

        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/administracao/auditoria?entidade=Cliente&entidadeId={id}&acao=Criado"));
        var itens = pagina.GetProperty("itens");
        Assert.Equal(1, pagina.GetProperty("total").GetInt32());
        Assert.Equal("Cliente", itens[0].GetProperty("entidade").GetString());
        Assert.Equal("Criado", itens[0].GetProperty("acao").GetString());
        Assert.False(string.IsNullOrWhiteSpace(itens[0].GetProperty("usuario").GetString()));
        Assert.Contains("Cliente auditado", itens[0].GetProperty("alteracoes").GetString());

        var outraAcao = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/administracao/auditoria?entidadeId={id}&acao=Excluido"));
        Assert.Equal(0, outraAcao.GetProperty("total").GetInt32());

        var entidades = await _ana.GetFromJsonAsync<JsonElement>(U("/api/administracao/auditoria/entidades"));
        Assert.Contains("Cliente", entidades.EnumerateArray().Select(e => e.GetString()));
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_o_log_da_outra()
    {
        var id = await CriarClienteAsync(_ana, "Só da Ana");

        var daBia = await _bia.GetFromJsonAsync<JsonElement>(U($"/api/administracao/auditoria?entidadeId={id}"));
        Assert.Equal(0, daBia.GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Filtro_de_periodo_usa_o_dia_e_o_administrador_da_plataforma_nao_acessa()
    {
        var id = await CriarClienteAsync(_ana, "De hoje");
        var hoje = DateTime.UtcNow.AddHours(-3).ToString("yyyy-MM-dd");
        var ontem = DateTime.UtcNow.AddHours(-3).AddDays(-1).ToString("yyyy-MM-dd");

        var hojeOk = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/administracao/auditoria?entidadeId={id}&de={hoje}&ate={hoje}"));
        Assert.Equal(1, hojeOk.GetProperty("total").GetInt32());
        var soOntem = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/administracao/auditoria?entidadeId={id}&de={ontem}&ate={ontem}"));
        Assert.Equal(0, soOntem.GetProperty("total").GetInt32());

        Assert.Equal(HttpStatusCode.Forbidden, (await _admin.GetAsync(U("/api/administracao/auditoria"))).StatusCode);
    }

    [Fact]
    public async Task Senha_hash_nunca_aparece_no_log()
    {
        await CriarClienteAsync(_ana, "Qualquer");
        var pagina = await _ana.GetStringAsync(U("/api/administracao/auditoria?tamanho=100"));
        Assert.DoesNotContain("SenhaHash", pagina);
        Assert.DoesNotContain("TokenHash", pagina);
    }
}
