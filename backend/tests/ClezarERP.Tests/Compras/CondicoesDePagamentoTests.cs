using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Compras;

/// <summary>
/// Condição de pagamento (à vista, 3x, 30/60/90 dias): cadastro de Compras. Venda não usa nada cadastrado: escolhe meio, parcelas e
/// bandeira na hora. As regras comuns dos cadastros com nome (nome único, versão, isolamento) são provadas em
/// <see cref="Estoque.CadastrosComNomeTests"/> e <see cref="Financeiro.CadastrosDeApoioTests"/>; aqui, as próprias.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class CondicoesDePagamentoTests(PostgresFixture postgres) : IAsyncLifetime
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
        var empresaA = await cenario.CriarEmpresaAsync(_admin);
        var empresaB = await cenario.CriarEmpresaAsync(_admin);
        _ana = await cenario.UsuarioAsync(_admin, empresaA);
        _bia = await cenario.UsuarioAsync(_admin, empresaB);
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

    [Theory]
    [InlineData(0, 0, 0, false)]
    [InlineData(1, 0, 0, true)]
    [InlineData(3, 30, 30, true)]
    [InlineData(3, 30, 0, false)]
    [InlineData(61, 30, 30, false)]
    [InlineData(1, -1, 0, false)]
    public async Task Valida_parcelas_e_prazos(int parcelas, int primeiro, int intervalo, bool valida)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/compras/condicoes-de-pagamento"), new { nome = Nome("Condicao"), numeroDeParcelas = parcelas, primeiroVencimentoEmDias = primeiro, intervaloEmDias = intervalo });
        Assert.Equal(valida ? HttpStatusCode.Created : HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task A_vista_zera_o_intervalo()
    {
        var r = await _ana.PostAsJsonAsync(U("/api/compras/condicoes-de-pagamento"), new { nome = Nome("Vista"), numeroDeParcelas = 1, primeiroVencimentoEmDias = 0, intervaloEmDias = 15 });
        Assert.Equal(0, (await CorpoAsync(r)).GetProperty("intervaloEmDias").GetInt32());
    }

    [Fact]
    public async Task Nome_e_unico_por_empresa_e_uma_empresa_nao_ve_a_condicao_da_outra()
    {
        var nome = Nome("Unica");
        object dados(string n) => new { nome = n, numeroDeParcelas = 3, primeiroVencimentoEmDias = 30, intervaloEmDias = 30 };
        var criada = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/compras/condicoes-de-pagamento"), dados(nome)));

        Assert.Equal(HttpStatusCode.Conflict, (await _ana.PostAsJsonAsync(U("/api/compras/condicoes-de-pagamento"), dados(nome.ToUpperInvariant()))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await _bia.PostAsJsonAsync(U("/api/compras/condicoes-de-pagamento"), dados(nome))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/compras/condicoes-de-pagamento/{criada.GetProperty("id").GetGuid()}"))).StatusCode);

        var semEmpresa = await _admin.GetAsync(U("/api/compras/condicoes-de-pagamento"));
        Assert.True(semEmpresa.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized, semEmpresa.StatusCode.ToString());
    }
}
