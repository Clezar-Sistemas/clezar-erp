using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Financeiro;

/// <summary>
/// Meios de pagamento: cadastro da empresa (dinheiro, PIX, "Crédito Stone"...), cada um com um tipo fiscal, parâmetros de como o
/// dinheiro chega e, no cartão, a tabela de taxas por bandeira e parcelas.
/// </summary>
[Collection(PostgresCollection.Nome)]
public sealed class MeiosDePagamentoTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static object Taxa(string bandeira, int parcelas, decimal percentual) => new { bandeira, parcelas, taxaPercentual = percentual };

    private static object Meio(string nome, string tipo, uint? versao = null, bool aceitaParcelas = false, string quemPaga = "Empresa", bool conciliacao = false, Guid? conta = null, int prazo = 0, string modo = "TudoJunto", object[]? taxas = null) =>
        new { nome, tipo, aceitaParcelas, quemPagaATaxa = quemPaga, aguardaConciliacao = conciliacao, contaBancariaId = conta, prazoEmDiasUteis = prazo, modo, taxas = taxas ?? [], versao };

    private static async Task<Guid> CriarContaAsync(HttpClient c)
    {
        var r = await c.PostAsJsonAsync(U("/api/financeiro/contas-bancarias"), new { nome = $"Conta {Guid.NewGuid():N}"[..20], tipo = "Caixa", saldoInicial = 0 });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await CorpoAsync(r)).GetProperty("id").GetGuid();
    }

    private static List<(string Bandeira, int Parcelas, decimal Taxa)> Taxas(JsonElement meio) =>
        [.. meio.GetProperty("taxas").EnumerateArray().Select(t => (t.GetProperty("bandeira").GetString()!, t.GetProperty("parcelas").GetInt32(), t.GetProperty("taxaPercentual").GetDecimal()))];

    private static uint Versao(JsonElement meio) => (uint)meio.GetProperty("versao").GetInt64();

    [Fact]
    public async Task Cria_um_meio_de_cartao_com_as_taxas_e_devolve_na_ordem()
    {
        var conta = await CriarContaAsync(_ana);
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio("Crédito Stone", "CartaoDeCredito", aceitaParcelas: true, quemPaga: "Cliente", conciliacao: true, conta: conta, prazo: 2, modo: "ParcelaAParcela", taxas:
        [
            Taxa("Visa", 3, 4.5m),
            Taxa("Qualquer", 1, 3.1m),
            Taxa("Elo", 1, 3.5m),
            Taxa("Visa", 1, 3.2m),
        ]));
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.NotNull(r.Headers.Location);

        var meio = await CorpoAsync(r);
        Assert.Equal("CartaoDeCredito", meio.GetProperty("tipo").GetString());
        Assert.True(meio.GetProperty("aceitaParcelas").GetBoolean());
        Assert.Equal("Cliente", meio.GetProperty("quemPagaATaxa").GetString());
        Assert.True(meio.GetProperty("aguardaConciliacao").GetBoolean());
        Assert.Equal("ParcelaAParcela", meio.GetProperty("modo").GetString());
        Assert.Equal(2, meio.GetProperty("prazoEmDiasUteis").GetInt32());
        Assert.False(string.IsNullOrEmpty(meio.GetProperty("contaBancaria").GetString()));

        // Por parcelas e, dentro delas, pela bandeira na ordem das colunas da tela (Qualquer, Visa, Mastercard, Elo...).
        Assert.Equal([("Qualquer", 1, 3.1m), ("Visa", 1, 3.2m), ("Elo", 1, 3.5m), ("Visa", 3, 4.5m)], Taxas(meio));

        var lido = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/meios-de-pagamento/{meio.GetProperty("id").GetGuid()}")));
        Assert.Equal(Taxas(meio), Taxas(lido));
    }

    [Fact]
    public async Task A_empresa_cria_quantos_meios_quiser_inclusive_do_mesmo_tipo()
    {
        var prefixo = Nome("Cred");
        foreach (var operadora in new[] { "Stone", "Cielo" })
        {
            var r = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio($"{prefixo} {operadora}", "CartaoDeCredito", aceitaParcelas: true, taxas: [Taxa("Qualquer", 1, 3m)]));
            Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        }

        var vale = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio($"{prefixo} Vale-presente", "Outros"));
        Assert.Equal(HttpStatusCode.Created, vale.StatusCode);

        var lista = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/meios-de-pagamento?busca={prefixo}"));
        Assert.Equal(3, lista.GetProperty("total").GetInt32());
        var cartoes = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/meios-de-pagamento?busca={prefixo}&filtro=tipo:CartaoDeCredito"));
        Assert.Equal(2, cartoes.GetProperty("total").GetInt32());
    }

    [Theory]
    [InlineData("Dinheiro", true, false)]
    [InlineData("Pix", true, false)]
    [InlineData("CartaoDeDebito", true, false)]
    [InlineData("Transferencia", true, false)]
    [InlineData("Outros", true, false)]
    [InlineData("CartaoDeCredito", true, true)]
    [InlineData("Boleto", true, true)]
    [InlineData("Dinheiro", false, true)]
    public async Task So_credito_e_boleto_aceitam_parcelas(string tipo, bool aceitaParcelas, bool valido)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("Meio"), tipo, aceitaParcelas: aceitaParcelas));
        Assert.Equal(valido ? HttpStatusCode.Created : HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Theory]
    [InlineData("Pix")]
    [InlineData("Dinheiro")]
    [InlineData("Boleto")]
    [InlineData("Outros")]
    public async Task So_cartao_tem_tabela_de_taxas(string tipo)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("Meio"), tipo, taxas: [Taxa("Qualquer", 1, 1m)]));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Theory]
    [InlineData("CartaoDeDebito", "Visa", 2, 1, false)]
    [InlineData("CartaoDeDebito", "Visa", 1, 1, true)]
    [InlineData("CartaoDeCredito", "Visa", 1, 1, true)]
    [InlineData("CartaoDeCredito", "Visa", 24, 1, true)]
    [InlineData("CartaoDeCredito", "Visa", 25, 1, false)]
    [InlineData("CartaoDeCredito", "Visa", 0, 1, false)]
    [InlineData("CartaoDeCredito", "Visa", 3, 100.5, false)]
    [InlineData("CartaoDeCredito", "Visa", 3, -1, false)]
    [InlineData("CartaoDeCredito", "Inexistente", 1, 1, false)]
    public async Task Valida_cada_taxa(string tipo, string bandeira, int parcelas, double percentual, bool valida)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("Cartao"), tipo, aceitaParcelas: tipo == "CartaoDeCredito", taxas: [Taxa(bandeira, parcelas, (decimal)percentual)]));
        Assert.Equal(valida ? HttpStatusCode.Created : HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task Recusa_taxa_repetida_prazo_fora_da_faixa_tipo_invalido_e_conta_inexistente_ou_de_outra_empresa()
    {
        var conta = await CriarContaAsync(_ana);

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "CartaoDeCredito", taxas: [Taxa("Visa", 1, 1m), Taxa("Visa", 1, 2m)]))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Pix", conta: conta, prazo: -1))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Pix", conta: conta, prazo: 366))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Inexistente"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Pix", quemPaga: "Governo"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Pix", conta: Guid.NewGuid()))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(" ", "Pix"))).StatusCode);

        var contaDaBia = await CriarContaAsync(_bia);
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(Nome("M"), "Pix", conta: contaDaBia))).StatusCode);
    }

    [Fact]
    public async Task Atualizar_substitui_as_taxas_e_mexer_so_nelas_muda_a_versao()
    {
        var nome = Nome("Cred");
        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome, "CartaoDeCredito", aceitaParcelas: true, taxas: [Taxa("Qualquer", 1, 3m), Taxa("Visa", 2, 4m)])));
        var id = criado.GetProperty("id").GetGuid();
        var v1 = Versao(criado);

        // Mesmos parâmetros: só as taxas mudam (uma sai, uma é ajustada, uma entra).
        var edicao = await _ana.PutAsJsonAsync(U($"/api/financeiro/meios-de-pagamento/{id}"), Meio(nome, "CartaoDeCredito", v1, aceitaParcelas: true, taxas: [Taxa("Qualquer", 1, 3.5m), Taxa("Mastercard", 3, 5m)]));
        Assert.Equal(HttpStatusCode.OK, edicao.StatusCode);
        var editado = await CorpoAsync(edicao);
        Assert.Equal([("Qualquer", 1, 3.5m), ("Mastercard", 3, 5m)], Taxas(editado));
        Assert.NotEqual(v1, Versao(editado));

        // Quem partiu da versão antiga não sobrescreve a edição nova.
        var velha = await _ana.PutAsJsonAsync(U($"/api/financeiro/meios-de-pagamento/{id}"), Meio(nome, "CartaoDeCredito", v1, aceitaParcelas: true));
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U($"/api/financeiro/meios-de-pagamento/{id}"), Meio(nome, "CartaoDeCredito"))).StatusCode);
    }

    [Fact]
    public async Task Pode_tirar_a_conta_e_todas_as_taxas_e_trocar_o_tipo_quando_o_resto_combina()
    {
        var conta = await CriarContaAsync(_ana);
        var nome = Nome("Meio");
        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome, "CartaoDeCredito", aceitaParcelas: true, conta: conta, taxas: [Taxa("Qualquer", 1, 3m)])));
        var id = criado.GetProperty("id").GetGuid();

        // Virar débito exige que as parcelas deixem de valer e as taxas sejam de 1 parcela.
        Assert.Equal(HttpStatusCode.BadRequest, (await _ana.PutAsJsonAsync(U($"/api/financeiro/meios-de-pagamento/{id}"), Meio(nome, "CartaoDeDebito", Versao(criado), aceitaParcelas: true, conta: conta))).StatusCode);

        var r = await _ana.PutAsJsonAsync(U($"/api/financeiro/meios-de-pagamento/{id}"), Meio(nome, "CartaoDeDebito", Versao(criado), conta: null));
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var meio = await CorpoAsync(r);
        Assert.Equal("CartaoDeDebito", meio.GetProperty("tipo").GetString());
        Assert.Equal(0, meio.GetProperty("taxas").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, meio.GetProperty("contaBancariaId").ValueKind);
        Assert.False(meio.GetProperty("aceitaParcelas").GetBoolean());
    }

    [Fact]
    public async Task Nome_e_unico_por_empresa_sem_diferenciar_maiusculas_e_a_outra_empresa_aceita()
    {
        var nome = Nome("Unico");
        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome, "Pix")));

        var repetido = await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome.ToUpperInvariant(), "Dinheiro"));
        Assert.Equal(HttpStatusCode.Conflict, repetido.StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await _bia.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome, "Pix"))).StatusCode);

        var id = criado.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/financeiro/meios-de-pagamento/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/financeiro/meios-de-pagamento/{id}/desativar"), null)).StatusCode);
    }

    [Fact]
    public async Task Desativar_e_reativar_mantem_as_taxas_e_o_meio_sai_das_buscas_de_ativos()
    {
        var nome = Nome("Cred");
        var criado = await CorpoAsync(await _ana.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio(nome, "CartaoDeCredito", aceitaParcelas: true, taxas: [Taxa("Qualquer", 1, 3m)])));
        var id = criado.GetProperty("id").GetGuid();

        var desativado = await CorpoAsync(await _ana.PostAsync(U($"/api/financeiro/meios-de-pagamento/{id}/desativar"), null));
        Assert.False(desativado.GetProperty("ativo").GetBoolean());
        Assert.Single(Taxas(desativado));

        var ativos = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/financeiro/meios-de-pagamento?busca={nome}&filtro=ativo:true"));
        Assert.Equal(0, ativos.GetProperty("total").GetInt32());
        (await _ana.PostAsync(U($"/api/financeiro/meios-de-pagamento/{id}/reativar"), null)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Criar_os_meios_comuns_cria_dinheiro_pix_debito_e_credito_com_os_padroes_e_nao_duplica()
    {
        var primeira = await _ana.PostAsync(U("/api/financeiro/meios-de-pagamento/comuns"), null);
        Assert.Equal(HttpStatusCode.OK, primeira.StatusCode);
        var criados = (await CorpoAsync(primeira)).EnumerateArray().ToList();
        Assert.Equal(["Dinheiro", "PIX", "Cartão de débito", "Cartão de crédito"], criados.Select(m => m.GetProperty("nome").GetString()));

        var lista = (await _ana.GetFromJsonAsync<JsonElement>(U("/api/financeiro/meios-de-pagamento?tamanho=100"))).GetProperty("itens").EnumerateArray().ToList();
        var credito = lista.Single(m => m.GetProperty("nome").GetString() == "Cartão de crédito");
        Assert.True(credito.GetProperty("aceitaParcelas").GetBoolean());
        var dinheiro = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/meios-de-pagamento/{lista.Single(m => m.GetProperty("nome").GetString() == "Dinheiro").GetProperty("id").GetGuid()}")));
        Assert.False(dinheiro.GetProperty("aceitaParcelas").GetBoolean());
        Assert.False(dinheiro.GetProperty("aguardaConciliacao").GetBoolean());
        Assert.Equal(0, dinheiro.GetProperty("prazoEmDiasUteis").GetInt32());
        var debito = await CorpoAsync(await _ana.GetAsync(U($"/api/financeiro/meios-de-pagamento/{lista.Single(m => m.GetProperty("nome").GetString() == "Cartão de débito").GetProperty("id").GetGuid()}")));
        Assert.True(debito.GetProperty("aguardaConciliacao").GetBoolean());
        Assert.Equal(1, debito.GetProperty("prazoEmDiasUteis").GetInt32());
        Assert.False(debito.GetProperty("aceitaParcelas").GetBoolean());

        // De novo não cria nada: já existem.
        var segunda = await CorpoAsync(await _ana.PostAsync(U("/api/financeiro/meios-de-pagamento/comuns"), null));
        Assert.Equal(0, segunda.GetArrayLength());

        // A outra empresa tem os dela, sem enxergar os da primeira.
        Assert.Equal(4, (await CorpoAsync(await _bia.PostAsync(U("/api/financeiro/meios-de-pagamento/comuns"), null))).GetArrayLength());
    }

    [Fact]
    public async Task Criar_os_meios_comuns_respeita_o_que_a_empresa_ja_tem_com_o_mesmo_nome()
    {
        (await _bia.PostAsJsonAsync(U("/api/financeiro/meios-de-pagamento"), Meio("pix", "Pix"))).EnsureSuccessStatusCode();
        var criados = (await CorpoAsync(await _bia.PostAsync(U("/api/financeiro/meios-de-pagamento/comuns"), null))).EnumerateArray().Select(m => m.GetProperty("nome").GetString()).ToList();
        Assert.Equal(["Dinheiro", "Cartão de débito", "Cartão de crédito"], criados);
    }

    [Theory]
    [InlineData("GET", "")]
    [InlineData("POST", "/comuns")]
    public async Task Sem_empresa_na_sessao_o_acesso_e_negado(string metodo, string caminho)
    {
        var r = await _admin.SendAsync(new HttpRequestMessage(new HttpMethod(metodo), U($"/api/financeiro/meios-de-pagamento{caminho}")));
        Assert.True(r.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized, r.StatusCode.ToString());
    }

    [Fact]
    public void Tipos_e_bandeiras_seguem_os_codigos_da_nota_fiscal()
    {
        Assert.Equal(["01", "03", "04", "15", "17", "18", "99"], Enum.GetValues<MetodoDePagamento>().Select(m => m.CodigoNfe()));
        Assert.Equal("01", BandeiraDeCartao.Visa.CodigoNfe());
        Assert.Equal("02", BandeiraDeCartao.Mastercard.CodigoNfe());
        Assert.Equal("06", BandeiraDeCartao.Elo.CodigoNfe());
        Assert.Equal("07", BandeiraDeCartao.Hipercard.CodigoNfe());
        Assert.Equal("03", BandeiraDeCartao.Amex.CodigoNfe());
        Assert.Equal("99", BandeiraDeCartao.Qualquer.CodigoNfe());
        Assert.Equal("99", BandeiraDeCartao.Outras.CodigoNfe());

        // Todo valor tem código, para a emissão fiscal nunca esbarrar numa bandeira sem tradução.
        foreach (var b in Enum.GetValues<BandeiraDeCartao>())
        {
            Assert.Equal(2, b.CodigoNfe().Length);
        }
    }

    [Fact]
    public void Cada_tipo_tem_as_regras_e_os_padroes_certos()
    {
        Assert.Equal([MetodoDePagamento.CartaoDeCredito, MetodoDePagamento.Boleto], Enum.GetValues<MetodoDePagamento>().Where(t => t.PodeSerParcelado()));
        Assert.Equal([MetodoDePagamento.CartaoDeCredito, MetodoDePagamento.CartaoDeDebito], Enum.GetValues<MetodoDePagamento>().Where(t => t.TemTabelaDeTaxas()).Order());

        Assert.Equal(new PadraoDoMeio(true, true, 1), MetodoDePagamento.CartaoDeCredito.Padrao());
        Assert.Equal(new PadraoDoMeio(false, true, 1), MetodoDePagamento.CartaoDeDebito.Padrao());
        Assert.Equal(new PadraoDoMeio(false, false, 0), MetodoDePagamento.Pix.Padrao());
        Assert.Equal(new PadraoDoMeio(false, false, 0), MetodoDePagamento.Dinheiro.Padrao());

        Assert.True(MetodoDePagamento.Pix.RecebimentoImediato());
        Assert.False(MetodoDePagamento.CartaoDeCredito.RecebimentoImediato());
        Assert.False(MetodoDePagamento.Boleto.EhCartao());

        // Um padrão nunca contraria a regra do próprio tipo.
        foreach (var tipo in Enum.GetValues<MetodoDePagamento>())
        {
            Assert.True(!tipo.Padrao().AceitaParcelas || tipo.PodeSerParcelado());
        }
    }
}
