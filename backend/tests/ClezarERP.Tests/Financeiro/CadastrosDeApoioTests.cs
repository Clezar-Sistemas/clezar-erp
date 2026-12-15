using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>
/// Cadastros de apoio do financeiro: a lista de bancos (pronta, só leitura), conta bancária e categoria. As regras comuns
/// (nome único por empresa, versão, isolamento) são provadas para todos; as regras próprias de cada um, abaixo.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class CadastrosDeApoioTests(PostgresFixture postgres) : IAsyncLifetime
{
    private ApiFactory _api = null!;
    private Cenario _cenario = null!;
    private HttpClient _admin = null!;
    private HttpClient _ana = null!;
    private HttpClient _bia = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        _cenario = new Cenario(_api);
        _admin = await _cenario.AdminAsync();
        var empresaA = await _cenario.CriarEmpresaAsync(_admin);
        var empresaB = await _cenario.CriarEmpresaAsync(_admin);
        _ana = await _cenario.UsuarioAsync(_admin, empresaA);
        _bia = await _cenario.UsuarioAsync(_admin, empresaB);
    }

    public async Task DisposeAsync()
    {
        _ana.Dispose();
        _bia.Dispose();
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static string Nome(string prefixo) => $"{prefixo}{Guid.NewGuid():N}"[..16];

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    /// <summary>Um banco da lista que vem pronta (a lista é a mesma para todas as empresas).</summary>
    private static async Task<JsonElement> BancoAsync(HttpClient c, string codigo = "341")
    {
        var pagina = await c.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/bancos?filtro=codigo:{codigo}"));
        return pagina.GetProperty("itens").EnumerateArray().Single();
    }

    private async Task<JsonElement> CriarContaAsync(HttpClient c, string? nome = null)
    {
        var banco = await BancoAsync(c);
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-bancarias"), new
        {
            nome = nome ?? Nome("Conta"),
            tipo = "ContaCorrente",
            bancoId = banco.GetProperty("id").GetGuid(),
            agencia = "0001",
            numero = "12345-6",
            saldoInicial = 100.5m,
        });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    [Fact]
    public async Task Lista_de_bancos_vem_pronta_e_e_igual_para_todas_as_empresas()
    {
        var daAna = await _ana.GetFromJsonAsync<JsonElement>(U("/api/financeiro/bancos?tamanho=100"));
        Assert.True(daAna.GetProperty("total").GetInt32() > 400);

        // Sem ordem pedida, vem pelo código.
        var codigos = daAna.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("codigo").GetString()!).ToList();
        Assert.Equal([.. codigos.Order(StringComparer.Ordinal)], codigos);
        Assert.Equal("001", codigos[0]);

        // A mesma linha, com o mesmo id, nas duas empresas: não há cópia por empresa.
        Assert.Equal((await BancoAsync(_ana)).GetProperty("id").GetGuid(), (await BancoAsync(_bia)).GetProperty("id").GetGuid());
    }

    [Theory]
    [InlineData("341", "341")]
    [InlineData("itau", "341")]
    [InlineData("stone", "197")]
    [InlineData("nu pagamentos", "260")]
    public async Task Busca_de_banco_acha_por_codigo_ou_nome_sem_diferenciar_acento_nem_caixa(string busca, string esperado)
    {
        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/bancos?busca={Uri.EscapeDataString(busca)}"));
        var codigos = pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("codigo").GetString()).ToList();
        Assert.Contains(esperado, codigos);
    }

    [Fact]
    public async Task Obtem_um_banco_e_a_lista_nao_aceita_gravacao()
    {
        var banco = await BancoAsync(_ana, "237");
        var id = banco.GetProperty("id").GetGuid();
        var completo = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/bancos/{id}")));
        Assert.Equal("237", completo.GetProperty("codigo").GetString());
        Assert.Equal(8, completo.GetProperty("ispb").GetString()!.Length);

        Assert.Equal(HttpStatusCode.NotFound, (await _ana.GetAsync(U($"/api/financeiro/bancos/{Guid.NewGuid()}"))).StatusCode);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await _ana.PostAsJsonAsync(U("/api/financeiro/bancos"), new { codigo = "999", nome = "Meu banco" })).StatusCode);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await _ana.PutAsJsonAsync(U($"/api/financeiro/bancos/{id}"), new { codigo = "999", nome = "Outro" })).StatusCode);
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await _ana.DeleteAsync(U($"/api/financeiro/bancos/{id}"))).StatusCode);
    }

    [Fact]
    public async Task Conta_corrente_exige_banco_e_caixa_nao_guarda_dados_de_banco()
    {
        var semBanco = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-bancarias"), new { nome = Nome("Conta"), tipo = "ContaCorrente", saldoInicial = 0 });
        Assert.Equal(HttpStatusCode.BadRequest, semBanco.StatusCode);

        var inexistente = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-bancarias"), new { nome = Nome("Conta"), tipo = "ContaCorrente", bancoId = Guid.NewGuid(), saldoInicial = 0 });
        Assert.Equal(HttpStatusCode.BadRequest, inexistente.StatusCode);

        var conta = await CriarContaAsync(_ana);
        Assert.False(string.IsNullOrEmpty(conta.GetProperty("banco").GetString()));
        Assert.Equal(100.5m, conta.GetProperty("saldoInicial").GetDecimal());

        // Caixa não tem banco, agência nem número: o que vier é descartado.
        var banco = await BancoAsync(_ana);
        var caixa = await _ana.PostAsJsonAsync(U("/api/financeiro/contas-bancarias"), new
        {
            nome = Nome("Caixa"),
            tipo = "Caixa",
            bancoId = banco.GetProperty("id").GetGuid(),
            agencia = "1",
            numero = "2",
            saldoInicial = 50,
        });
        Assert.Equal(HttpStatusCode.Created, caixa.StatusCode);
        var corpo = await CorpoAsync(caixa);
        Assert.Equal(JsonValueKind.Null, corpo.GetProperty("bancoId").ValueKind);
        Assert.Equal(JsonValueKind.Null, corpo.GetProperty("agencia").ValueKind);
        Assert.Equal(JsonValueKind.Null, corpo.GetProperty("numero").ValueKind);
    }

    [Fact]
    public async Task Categoria_filtra_por_natureza()
    {
        var prefixo = Nome("Cat");
        (await _ana.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome = $"{prefixo} receita", natureza = "Receita" })).EnsureSuccessStatusCode();
        (await _ana.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome = $"{prefixo} despesa", natureza = "Despesa" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome = Nome("Cat"), natureza = "Outra" })).StatusCode);

        var pagina = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/categorias-financeiras?busca={prefixo}&filtro=natureza:Despesa"));
        var nomes = pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()).ToList();
        Assert.Equal([$"{prefixo} despesa"], nomes);
    }

    [Fact]
    public async Task Nome_e_unico_por_empresa_e_uma_empresa_nao_ve_o_cadastro_da_outra()
    {
        var nome = Nome("Unico");
        var criada = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome, natureza = "Despesa" }));
        var repetida = await _ana.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome = nome.ToUpperInvariant(), natureza = "Receita" });
        Assert.Equal(HttpStatusCode.Conflict, repetida.StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await _bia.PostAsJsonAsync(U("/api/financeiro/categorias-financeiras"), new { nome, natureza = "Despesa" })).StatusCode);

        var id = criada.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/financeiro/categorias-financeiras/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/financeiro/categorias-financeiras/{id}/desativar"), null)).StatusCode);

        var contaDaAna = await CriarContaAsync(_ana);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/financeiro/contas-bancarias/{contaDaAna.GetProperty("id").GetGuid()}"))).StatusCode);
    }

    [Theory]
    [InlineData("bancos")]
    [InlineData("contas-bancarias")]
    [InlineData("categorias-financeiras")]
    public async Task Sem_empresa_na_sessao_o_acesso_e_negado(string rota)
    {
        var r = await _admin.GetAsync(U($"/api/{rota}"));
        Assert.True(r.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized, $"{rota}: {r.StatusCode}");
    }
}
