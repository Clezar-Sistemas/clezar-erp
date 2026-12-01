using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Vendas;

/// <summary>A configuração de vendas da empresa: padrões, gravação, validação e isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ConfiguracaoDeVendasTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static object Pedido(bool permitir = false, int dias = 3, string? parcial = null, string? concluida = null) => new
    {
        permitirVendaSemEstoque = permitir,
        avisarVendaSemEstoque = true,
        destacarTamanhosSemEstoque = true,
        diasDeAlertaDeEncomenda = dias,
        mensagemDeEncomendaParcial = parcial,
        mensagemDeEncomendaConcluida = concluida,
    };

    [Fact]
    public async Task Sem_nada_gravado_valem_os_padroes()
    {
        var configuracao = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/configuracao")));

        Assert.False(configuracao.GetProperty("permitirVendaSemEstoque").GetBoolean());
        Assert.True(configuracao.GetProperty("avisarVendaSemEstoque").GetBoolean());
        Assert.True(configuracao.GetProperty("destacarTamanhosSemEstoque").GetBoolean());
        Assert.Equal("Referencia", configuracao.GetProperty("identificacaoNoAviso").GetString());
        Assert.Equal(3, configuracao.GetProperty("diasDeAlertaDeEncomenda").GetInt32());
        Assert.Contains("{referencia}", configuracao.GetProperty("mensagemDeEncomendaParcial").GetString(), StringComparison.Ordinal);
        Assert.Contains("{referencia}", configuracao.GetProperty("mensagemDeEncomendaConcluida").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Grava_e_regrava_a_mesma_linha_da_empresa()
    {
        var primeira = await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(permitir: true, dias: 5, parcial: "Parte pronta, {cliente}!"));
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        var segunda = await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(permitir: false, dias: 7, parcial: "Parte pronta, {cliente}!"));
        Assert.Equal(HttpStatusCode.OK, segunda.StatusCode);

        var configuracao = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/configuracao")));

        Assert.False(configuracao.GetProperty("permitirVendaSemEstoque").GetBoolean());
        Assert.Equal(7, configuracao.GetProperty("diasDeAlertaDeEncomenda").GetInt32());
        Assert.Equal("Parte pronta, {cliente}!", configuracao.GetProperty("mensagemDeEncomendaParcial").GetString());
    }

    [Fact]
    public async Task Mensagem_vazia_volta_ao_texto_padrao()
    {
        await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(parcial: "Meu texto"));

        await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(parcial: "   "));

        var configuracao = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/configuracao")));
        Assert.Contains("encomenda {referencia}", configuracao.GetProperty("mensagemDeEncomendaParcial").GetString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Grava_como_o_produto_aparece_no_aviso_de_falta()
    {
        var resposta = await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), new { diasDeAlertaDeEncomenda = 3, identificacaoNoAviso = "Descricao" });
        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);

        var configuracao = await CorpoAsync(await _ana.GetAsync(U("/api/vendas/configuracao")));

        Assert.Equal("Descricao", configuracao.GetProperty("identificacaoNoAviso").GetString());
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(61)]
    public async Task Dias_de_alerta_fora_da_faixa_voltam_400(int dias)
    {
        var resposta = await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(dias: dias));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
    }

    [Fact]
    public async Task Cada_empresa_tem_a_sua_configuracao()
    {
        await _ana.PutAsJsonAsync(U("/api/vendas/configuracao"), Pedido(permitir: true, dias: 9));

        var daBia = await CorpoAsync(await _bia.GetAsync(U("/api/vendas/configuracao")));

        Assert.False(daBia.GetProperty("permitirVendaSemEstoque").GetBoolean());
        Assert.Equal(3, daBia.GetProperty("diasDeAlertaDeEncomenda").GetInt32());
    }
}
