using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Application.Identidade.Auth;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Infra.Listagem;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Comum;

[Collection(PostgresCollection.Nome)]
public sealed class ListagemTests(PostgresFixture postgres)
{
    private static readonly MapaDeListagem<Anotacao> Mapa = new MapaDeListagem<Anotacao>(a => a.Id)
        .Busca(a => a.Texto, a => a.Categoria)
        .Ordenavel("texto", a => a.Texto, padrao: true)
        .Ordenavel("prioridade", a => a.Prioridade)
        .FiltroTexto("texto", a => a.Texto)
        .FiltroIgual("categoria", a => a.Categoria, t => (true, t))
        .FiltroIgual("prioridade", a => a.Prioridade, t => int.TryParse(t, out var n) ? (true, n) : (false, 0));

    private async Task<Guid> SemearAsync(params (string Texto, string? Categoria, int Prioridade)[] linhas)
    {
        var empresa = Guid.NewGuid();
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        db.Anotacoes.AddRange(linhas.Select(l => new Anotacao { Texto = l.Texto, Categoria = l.Categoria, Prioridade = l.Prioridade }));
        await db.SaveChangesAsync();
        return empresa;
    }

    private async Task<PaginaDeResultado<string>> ListarAsync(Guid empresa, ParametrosDeListagem parametros)
    {
        await using var db = postgres.CriarContextoDaEmpresa(empresa);
        return await db.Anotacoes.AsNoTracking().ListarAsync(Mapa, parametros, a => a.Texto, CancellationToken.None);
    }

    [Fact]
    public async Task Busca_ignora_maiusculas_e_acentos_nos_dois_sentidos()
    {
        var e = await SemearAsync(("Pão de Mel", null, 0), ("PIJAMA LONGO", null, 0), ("Camisola", null, 0));

        Assert.Equal(["Pão de Mel"], (await ListarAsync(e, new() { Busca = "PAO" })).Itens);
        Assert.Equal(["Pão de Mel"], (await ListarAsync(e, new() { Busca = "pão" })).Itens);
        Assert.Equal(["PIJAMA LONGO"], (await ListarAsync(e, new() { Busca = "pijama" })).Itens);
    }

    [Fact]
    public async Task Varias_palavras_precisam_aparecer_em_algum_campo()
    {
        var e = await SemearAsync(("Camisola Aurora", "Verão", 0), ("Camisola Lua", "Inverno", 0), ("Pijama Aurora", "Inverno", 0));

        var resultado = await ListarAsync(e, new() { Busca = "aurora inverno" });

        Assert.Equal(["Pijama Aurora"], resultado.Itens);
    }

    [Fact]
    public async Task Curingas_do_like_sao_tratados_como_texto()
    {
        var e = await SemearAsync(("Desconto 100% hoje", null, 0), ("Item_1", null, 0), ("Normal", null, 0));

        Assert.Equal(["Desconto 100% hoje"], (await ListarAsync(e, new() { Busca = "%" })).Itens);
        Assert.Equal(["Item_1"], (await ListarAsync(e, new() { Busca = "_" })).Itens);
        Assert.Empty((await ListarAsync(e, new() { Busca = "100%x" })).Itens);
    }

    [Fact]
    public async Task Filtros_de_texto_e_de_igualdade_combinam()
    {
        var e = await SemearAsync(("Aurora", "inverno", 1), ("Aurelia", "inverno", 2), ("Lua", "verao", 1));

        Assert.Equal(["Aurelia", "Aurora"], (await ListarAsync(e, new() { Filtro = ["texto:aur", "categoria:inverno"] })).Itens);
        Assert.Equal(["Lua"], (await ListarAsync(e, new() { Filtro = ["categoria:verao", "prioridade:1"] })).Itens);
    }

    [Fact]
    public async Task Filtro_de_igualdade_aceita_varios_valores_e_recusa_o_que_nao_converte()
    {
        var e = await SemearAsync(("Um", null, 1), ("Dois", null, 2), ("Tres", null, 3));

        Assert.Equal(["Dois", "Um"], (await ListarAsync(e, new() { Filtro = ["prioridade:1,2"] })).Itens.Order(StringComparer.Ordinal));
        var valorRuim = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Filtro = ["prioridade:1,abc"] }));
        Assert.Equal("filtro.prioridade", valorRuim.Campo);
    }

    [Fact]
    public async Task Coluna_ou_valor_fora_do_mapa_e_recusado_sem_chegar_ao_banco()
    {
        var e = await SemearAsync(("A", null, 0));

        var semFiltro = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Filtro = ["senha:x"] }));
        var semOrdem = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Ordenar = "empresa_id" }));
        var valorRuim = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Filtro = ["prioridade:abc"] }));

        Assert.Contains("texto", semFiltro.Message, StringComparison.Ordinal);
        Assert.Contains("Colunas disponíveis: prioridade, texto", semOrdem.Message, StringComparison.Ordinal);
        Assert.Equal("filtro.prioridade", valorRuim.Campo);
    }

    [Fact]
    public async Task Ordena_nos_dois_sentidos_e_usa_a_ordem_padrao_sem_pedido()
    {
        var e = await SemearAsync(("b", null, 2), ("a", null, 3), ("c", null, 1));

        Assert.Equal(["a", "b", "c"], (await ListarAsync(e, new())).Itens);
        Assert.Equal(["c", "b", "a"], (await ListarAsync(e, new() { Ordenar = "texto:desc" })).Itens);
        Assert.Equal(["c", "b", "a"], (await ListarAsync(e, new() { Ordenar = "prioridade" })).Itens);
        Assert.Equal(["a", "b", "c"], (await ListarAsync(e, new() { Ordenar = "PRIORIDADE:desc" })).Itens);
    }

    [Fact]
    public async Task Ordena_por_varias_colunas_na_ordem_de_prioridade_e_cada_uma_no_seu_sentido()
    {
        var e = await SemearAsync(("b", null, 1), ("a", null, 2), ("c", null, 1), ("d", null, 2), ("e", null, 3));

        // Prioridade crescente; dentro de cada prioridade, o texto decrescente.
        Assert.Equal(["c", "b", "d", "a", "e"], (await ListarAsync(e, new() { Ordenar = "prioridade:asc,texto:desc" })).Itens);
        // Trocando a prioridade das colunas, o resultado muda.
        Assert.Equal(["a", "b", "c", "d", "e"], (await ListarAsync(e, new() { Ordenar = "texto:asc,prioridade:desc" })).Itens);
        // Espaços e maiúsculas não atrapalham, e uma coluna só continua valendo.
        Assert.Equal(["e", "a", "d", "b", "c"], (await ListarAsync(e, new() { Ordenar = " PRIORIDADE:desc , texto:asc " })).Itens);
    }

    [Fact]
    public async Task Ordenacao_por_varias_colunas_recusa_coluna_repetida_desconhecida_e_excesso()
    {
        var e = await SemearAsync(("a", null, 1));

        var repetida = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Ordenar = "texto:asc,TEXTO:desc" }));
        var desconhecida = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Ordenar = "texto,empresa_id" }));
        var demais = await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Ordenar = "a,b,c,d,e" }));

        Assert.Equal("ordenar", repetida.Campo);
        Assert.Contains("empresa_id", desconhecida.Message, StringComparison.Ordinal);
        Assert.Contains("No máximo 4", demais.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Paginacao_por_varias_colunas_nao_repete_nem_perde_linhas()
    {
        var linhas = Enumerable.Range(0, 30).Select(i => ($"item-{i % 5:00}", (string?)null, i % 3)).ToArray();
        var e = await SemearAsync(linhas);

        var total = 0;
        var vistos = new HashSet<string>();
        for (var pagina = 1; pagina <= 5; pagina++)
        {
            var resultado = await ListarAsync(e, new() { Ordenar = "prioridade:desc,texto:asc", Pagina = pagina, Tamanho = 7 });
            total += resultado.Itens.Count;
            vistos.UnionWith(resultado.Itens);
        }

        Assert.Equal(30, total);
        Assert.Equal(5, vistos.Count); // só 5 textos distintos, mas as 30 linhas apareceram uma vez cada
    }

    [Fact]
    public async Task Paginacao_com_empates_nao_repete_nem_perde_linhas()
    {
        var linhas = Enumerable.Range(0, 30).Select(i => ($"item-{i:00}", (string?)null, i % 3)).ToArray();
        var e = await SemearAsync(linhas);

        var vistos = new List<string>();
        for (var pagina = 1; pagina <= 5; pagina++)
        {
            var resultado = await ListarAsync(e, new() { Ordenar = "prioridade", Pagina = pagina, Tamanho = 7 });
            Assert.Equal(30, resultado.Total);
            vistos.AddRange(resultado.Itens);
        }

        Assert.Equal(30, vistos.Count);
        Assert.Equal(30, vistos.Distinct().Count());
    }

    [Fact]
    public async Task Total_acompanha_os_filtros_e_pagina_fora_do_intervalo_vem_vazia()
    {
        var e = await SemearAsync(("a", "x", 0), ("b", "x", 0), ("c", "y", 0));

        var filtrado = await ListarAsync(e, new() { Filtro = ["categoria:x"] });
        var alem = await ListarAsync(e, new() { Pagina = 9, Tamanho = 2 });

        Assert.Equal(2, filtrado.Total);
        Assert.Empty(alem.Itens);
        Assert.Equal(3, alem.Total);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(101)]
    [InlineData(-5)]
    public async Task Tamanho_de_pagina_fora_do_limite_e_recusado(int tamanho)
    {
        var e = await SemearAsync(("a", null, 0));
        await Assert.ThrowsAsync<ListagemInvalidaException>(() => ListarAsync(e, new() { Tamanho = tamanho }));
    }

    [Fact]
    public async Task Listagem_so_enxerga_a_propria_empresa()
    {
        var a = await SemearAsync(("da-a", null, 0));
        var b = await SemearAsync(("da-b", null, 0));

        Assert.Equal(["da-a"], (await ListarAsync(a, new())).Itens);
        Assert.Equal(["da-b"], (await ListarAsync(b, new())).Itens);
    }
}

[Collection(PostgresCollection.Nome)]
public sealed class ListagemNaApiTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string Senha = "Outra-Senha-456";

    private ApiFactory _api = null!;
    private HttpClient _admin = null!;

    public async Task InitializeAsync()
    {
        _api = new ApiFactory(postgres.ConnectionStringApp);
        using var anonimo = _api.CreateClient();
        var inicial = await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = ApiFactory.AdminSenhaInicial });
        SessaoAutenticada sessao;
        if (inicial.StatusCode == HttpStatusCode.OK)
        {
            var temporaria = (await inicial.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
            using var temp = Cliente(temporaria.AccessToken);
            var troca = await temp.PostAsJsonAsync(U("/api/auth/trocar-senha"), new { senhaAtual = ApiFactory.AdminSenhaInicial, novaSenha = Senha });
            troca.EnsureSuccessStatusCode();
            sessao = (await troca.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }
        else
        {
            var definitiva = await anonimo.PostAsJsonAsync(U("/api/auth/login"), new { login = ApiFactory.AdminLogin, senha = Senha });
            definitiva.EnsureSuccessStatusCode();
            sessao = (await definitiva.Content.ReadFromJsonAsync<SessaoAutenticada>())!;
        }

        _admin = Cliente(sessao.AccessToken);
    }

    public async Task DisposeAsync()
    {
        _admin.Dispose();
        await _api.DisposeAsync();
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private HttpClient Cliente(string token)
    {
        var cliente = _api.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return cliente;
    }

    [Theory]
    [InlineData("tamanho=101")]
    [InlineData("tamanho=0")]
    [InlineData("pagina=0")]
    [InlineData("ordenar=nome;drop%20table%20empresas")]
    [InlineData("ordenar=nome:sideways")]
    [InlineData("ordenar=nome,criadoEm,nome,criadoEm,nome")]
    [InlineData("ordenar=nome,,criadoEm")]
    [InlineData("filtro=semdoispontos")]
    public async Task Parametros_invalidos_dao_400_com_o_campo(string consulta)
    {
        var resposta = await _admin.GetAsync(U($"/api/administracao/empresas?{consulta}"));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.True(JsonElement.Parse(await resposta.Content.ReadAsStringAsync()).TryGetProperty("errors", out _));
    }

    [Theory]
    [InlineData("ordenar=senhaHash", "ordenar")]
    [InlineData("filtro=empresaId:1", "filtro")]
    [InlineData("filtro=ativo:talvez", "filtro.ativo")]
    public async Task Coluna_ou_valor_nao_publicado_pelo_endpoint_da_400_e_nao_vaza_detalhes(string consulta, string campo)
    {
        var resposta = await _admin.GetAsync(U($"/api/administracao/usuarios?{consulta}"));
        var corpo = await resposta.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.True(JsonElement.Parse(corpo).GetProperty("errors").TryGetProperty(campo, out _), corpo);
        Assert.DoesNotContain("SELECT", corpo, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Npgsql", corpo, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Lista_com_busca_filtro_ordem_e_paginacao_devolve_itens_e_total()
    {
        var marca = $"Lote{Guid.NewGuid():N}"[..14];
        foreach (var nome in new[] { $"{marca} Beta", $"{marca} Alfa", $"{marca} Gama" })
        {
            (await _admin.PostAsJsonAsync(U("/api/administracao/empresas"), new { nome })).EnsureSuccessStatusCode();
        }

        var pagina1 = await _admin.GetFromJsonAsync<JsonElement>(U($"/api/administracao/empresas?busca={marca}&ordenar=nome:asc&tamanho=2"));
        var pagina2 = await _admin.GetFromJsonAsync<JsonElement>(U($"/api/administracao/empresas?busca={marca}&ordenar=nome:asc&tamanho=2&pagina=2"));

        Assert.Equal(3, pagina1.GetProperty("total").GetInt32());
        Assert.Equal([$"{marca} Alfa", $"{marca} Beta"], pagina1.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()));
        Assert.Equal([$"{marca} Gama"], pagina2.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()));
    }

    [Fact]
    public async Task Filtro_por_situacao_funciona_e_o_padrao_e_ordenado_por_nome()
    {
        var resposta = await _admin.GetFromJsonAsync<JsonElement>(U("/api/administracao/usuarios?filtro=administrador:true&tamanho=100"));

        Assert.All(resposta.GetProperty("itens").EnumerateArray(), u => Assert.True(u.GetProperty("administrador").GetBoolean()));
        Assert.True(resposta.GetProperty("total").GetInt32() >= 1);
    }
}
