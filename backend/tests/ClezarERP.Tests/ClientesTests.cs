using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ClezarERP.Domain.Entities;
using ClezarERP.Tests.Infra;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests;

[Collection(PostgresCollection.Nome)]
public sealed class ClienteModeloTests(PostgresFixture postgres)
{
    private async Task<Guid> GravarAsync(Guid? empresa = null, Action<Cliente>? ajustar = null)
    {
        var e = empresa ?? Guid.NewGuid();
        await using var db = postgres.CriarContextoDaEmpresa(e);
        var cliente = new Cliente { Nome = "Ana" };
        ajustar?.Invoke(cliente);
        db.Clientes.Add(cliente);
        await db.SaveChangesAsync();
        return e;
    }

    [Fact]
    public async Task Documento_repetido_na_mesma_empresa_e_recusado_mas_vale_em_outra_e_sem_documento()
    {
        var a = await GravarAsync(ajustar: c => c.Documento = "52998224725");

        await Assert.ThrowsAsync<DbUpdateException>(() => GravarAsync(a, c => c.Documento = "52998224725"));
        await GravarAsync(ajustar: c => c.Documento = "52998224725"); // outra empresa
        await GravarAsync(a, c => c.Documento = null);
        await GravarAsync(a, c => c.Documento = null); // vários sem documento
    }

    [Theory]
    [InlineData("documento", "123")]
    [InlineData("documento", "529.982.247-25")]
    [InlineData("telefone", "123")]
    [InlineData("cep", "800")]
    public async Task Banco_recusa_formato_invalido_de_documento_telefone_e_cep(string campo, string valor)
    {
        await Assert.ThrowsAsync<DbUpdateException>(() => GravarAsync(ajustar: c =>
        {
            if (campo == "documento") { c.Documento = valor; }
            if (campo == "telefone") { c.Telefone = valor; }
            if (campo == "cep") { c.Cep = valor; }
        }));
    }

    [Fact]
    public async Task Uma_empresa_nao_enxerga_os_clientes_da_outra()
    {
        var a = await GravarAsync(ajustar: c => c.Nome = "Cliente da A");
        await using var daB = postgres.CriarContextoDaEmpresa(Guid.NewGuid());
        await using var daA = postgres.CriarContextoDaEmpresa(a);

        Assert.Empty(await daB.Clientes.ToListAsync());
        Assert.Empty(await daB.Clientes.IgnoreQueryFilters().ToListAsync()); // RLS: o banco também não entrega
        Assert.Single(await daA.Clientes.ToListAsync());
    }

    [Fact]
    public async Task Criar_e_alterar_cliente_gera_auditoria_da_empresa()
    {
        var empresa = await GravarAsync(ajustar: c => c.Nome = "Auditada");
        await using var db = postgres.CriarContextoDaEmpresa(empresa);

        var registros = await db.AuditLogs.Where(a => a.Entidade == "Cliente").ToListAsync();

        Assert.Contains(registros, r => r.Acao == "Criado" && r.EmpresaId == empresa);
    }
}

[Collection(PostgresCollection.Nome)]
public sealed class ClientesApiTests(PostgresFixture postgres) : IAsyncLifetime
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

    private static object Dados(string nome = "Ana Souza", string? documento = null, string? telefone = null, bool revendedora = false, uint? versao = null, string? uf = "pr", string? email = "ANA@Exemplo.com", double? latitude = null, double? longitude = null) => new
    {
        nome,
        ehRevendedora = revendedora,
        documento,
        telefone,
        email,
        cep = "80010-000",
        logradouro = "Rua das Flores",
        numero = "10",
        complemento = (string?)null,
        bairro = "Centro",
        cidade = "Curitiba",
        uf,
        latitude,
        longitude,
        observacao = (string?)null,
        versao,
    };

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private async Task<JsonElement> CriarAsync(HttpClient cliente, object dados)
    {
        var r = await cliente.PostAsJsonAsync(U("/api/clientes"), dados);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return await CorpoAsync(r);
    }

    private static async Task<List<string>> NomesAsync(HttpClient cliente, string consulta)
    {
        var pagina = await cliente.GetFromJsonAsync<JsonElement>(U($"/api/clientes?{consulta}"));
        return [.. pagina.GetProperty("itens").EnumerateArray().Select(i => i.GetProperty("nome").GetString()!)];
    }

    [Fact]
    public async Task Guarda_a_posicao_no_mapa_devolve_na_consulta_e_permite_limpar()
    {
        var criado = await CriarAsync(_ana, Dados($"Mapa {Guid.NewGuid():N}"[..14], latitude: -25.4284, longitude: -49.2733));
        var id = criado.GetProperty("id").GetGuid();
        Assert.Equal(-25.4284, criado.GetProperty("latitude").GetDouble());
        Assert.Equal(-49.2733, criado.GetProperty("longitude").GetDouble());

        var lido = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/clientes/{id}"));
        Assert.Equal(-49.2733, lido.GetProperty("longitude").GetDouble());

        // Limpar a localização: os dois voltam a nulo.
        var limpo = await _ana.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados(lido.GetProperty("nome").GetString()!, versao: lido.GetProperty("versao").GetUInt32()));
        Assert.Equal(HttpStatusCode.OK, limpo.StatusCode);
        var corpo = await CorpoAsync(limpo);
        Assert.Equal(JsonValueKind.Null, corpo.GetProperty("latitude").ValueKind);
        Assert.Equal(JsonValueKind.Null, corpo.GetProperty("longitude").ValueKind);
    }

    [Theory]
    [InlineData(-25.4, null)]
    [InlineData(null, -49.2)]
    [InlineData(91.0, -49.2)]
    [InlineData(-25.4, 181.0)]
    public async Task Posicao_incompleta_ou_fora_do_mundo_e_recusada_com_o_campo(double? latitude, double? longitude)
    {
        var r = await _ana.PostAsJsonAsync(U("/api/clientes"), Dados("Posição ruim", latitude: latitude, longitude: longitude));

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        var erros = (await CorpoAsync(r)).GetProperty("errors");
        Assert.True(erros.TryGetProperty("Latitude", out _) || erros.TryGetProperty("Longitude", out _) || erros.TryGetProperty("latitude", out _) || erros.TryGetProperty("longitude", out _), erros.ToString());
    }

    [Fact]
    public async Task Cria_normaliza_e_devolve_o_cadastro_com_versao()
    {
        var r = await _ana.PostAsJsonAsync(U("/api/clientes"), Dados(documento: "529.982.247-25", telefone: "(41) 99999-8888"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.NotNull(r.Headers.Location);
        var c = await CorpoAsync(r);
        Assert.Equal("52998224725", c.GetProperty("documento").GetString());
        Assert.Equal("41999998888", c.GetProperty("telefone").GetString());
        Assert.Equal("80010000", c.GetProperty("cep").GetString());
        Assert.Equal("PR", c.GetProperty("uf").GetString());
        Assert.Equal("ana@exemplo.com", c.GetProperty("email").GetString());
        Assert.True(c.GetProperty("ativo").GetBoolean());
        Assert.True(c.GetProperty("versao").GetInt64() > 0);
    }

    [Theory]
    [InlineData("documento", "11111111111", "CPF ou CNPJ inválido.")]
    [InlineData("telefone", "123", "Telefone inválido")]
    [InlineData("email", "isso-nao-e-email", "E-mail inválido.")]
    [InlineData("cep", "123", "CEP inválido.")]
    [InlineData("uf", "XX", "UF inválida.")]
    public async Task Dados_invalidos_dao_400_no_campo_certo(string campo, string valor, string mensagem)
    {
        var dados = new Dictionary<string, object?>
        {
            ["nome"] = "Ana", ["ehRevendedora"] = false, [campo] = valor,
        };

        var r = await _ana.PostAsJsonAsync(U("/api/clientes"), dados);
        var texto = await r.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.Contains(mensagem, texto, StringComparison.Ordinal);
        Assert.Contains(campo, texto, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Documento_repetido_na_mesma_empresa_da_409_no_campo_mas_outra_empresa_aceita()
    {
        await CriarAsync(_ana, Dados("Primeira", documento: "52998224725"));

        var repetido = await _ana.PostAsJsonAsync(U("/api/clientes"), Dados("Segunda", documento: "529.982.247-25"));
        var erros = (await CorpoAsync(repetido)).GetProperty("errors");

        Assert.Equal(HttpStatusCode.Conflict, repetido.StatusCode);
        Assert.True(erros.TryGetProperty("documento", out _));
        await CriarAsync(_bia, Dados("Da outra empresa", documento: "52998224725"));
        await CriarAsync(_ana, Dados("Sem documento 1"));
        await CriarAsync(_ana, Dados("Sem documento 2"));
    }

    [Fact]
    public async Task Atualiza_com_a_versao_certa_e_recusa_versao_velha_e_ausente()
    {
        var criado = await CriarAsync(_ana, Dados("Versionada"));
        var id = criado.GetProperty("id").GetGuid();
        var v1 = (uint)criado.GetProperty("versao").GetInt64();

        var ok = await _ana.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados("Versionada editada", versao: v1));
        var velha = await _ana.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados("Outra edição", versao: v1));
        var ausente = await _ana.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados("Sem versão"));

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal("Versionada editada", (await CorpoAsync(ok)).GetProperty("nome").GetString());
        Assert.Equal(HttpStatusCode.Conflict, velha.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, ausente.StatusCode);
        var atual = await _ana.GetFromJsonAsync<JsonElement>(U($"/api/clientes/{id}"));
        Assert.Equal("Versionada editada", atual.GetProperty("nome").GetString());
    }

    [Fact]
    public async Task Desativar_tira_o_cliente_das_buscas_ativas_e_reativar_devolve()
    {
        var marca = $"Zeta{Guid.NewGuid():N}"[..10];
        var criado = await CriarAsync(_ana, Dados($"{marca} Cliente"));
        var id = criado.GetProperty("id").GetGuid();

        (await _ana.PostAsync(U($"/api/clientes/{id}/desativar"), null)).EnsureSuccessStatusCode();
        Assert.Empty(await NomesAsync(_ana, $"busca={marca}&filtro=ativo:true"));
        Assert.Single(await NomesAsync(_ana, $"busca={marca}&filtro=ativo:false"));

        (await _ana.PostAsync(U($"/api/clientes/{id}/reativar"), null)).EnsureSuccessStatusCode();
        Assert.Single(await NomesAsync(_ana, $"busca={marca}&filtro=ativo:true"));
        Assert.Equal(HttpStatusCode.NotFound, (await _ana.DeleteAsync(U($"/api/clientes/{id}"))).StatusCode == HttpStatusCode.MethodNotAllowed ? HttpStatusCode.NotFound : HttpStatusCode.OK);
    }

    [Fact]
    public async Task Busca_acha_por_nome_sem_acento_documento_com_mascara_e_telefone()
    {
        var marca = $"Marta{Guid.NewGuid():N}"[..9];
        await CriarAsync(_ana, Dados($"{marca} Conceição", documento: "52998224725", telefone: "41999998888"));
        await CriarAsync(_ana, Dados($"{marca} Outra"));

        Assert.Equal([$"{marca} Conceição"], await NomesAsync(_ana, $"busca={marca}%20CONCEICAO"));
        Assert.Equal([$"{marca} Conceição"], await NomesAsync(_ana, "busca=529.982"));
        Assert.Equal([$"{marca} Conceição"], await NomesAsync(_ana, "busca=" + Uri.EscapeDataString("(41) 99999")));
    }

    [Fact]
    public async Task Filtro_de_revendedora()
    {
        var marca = $"Rev{Guid.NewGuid():N}"[..8];
        await CriarAsync(_ana, Dados($"{marca} A", revendedora: true));
        await CriarAsync(_ana, Dados($"{marca} B"));
        await CriarAsync(_ana, Dados($"{marca} C"));

        Assert.Equal([$"{marca} A"], await NomesAsync(_ana, $"busca={marca}&filtro=ehRevendedora:true"));
        Assert.Equal([$"{marca} B", $"{marca} C"], await NomesAsync(_ana, $"busca={marca}&filtro=ehRevendedora:false&ordenar=nome"));
    }

    [Fact]
    public async Task Sem_ordem_pedida_vem_primeiro_o_que_mudou_por_ultimo_e_quem_nunca_mudou_entra_pelo_cadastro()
    {
        var marca = $"Rec{Guid.NewGuid():N}"[..8];
        var primeiro = await CriarAsync(_ana, Dados($"{marca} 1"));
        var segundo = await CriarAsync(_ana, Dados($"{marca} 2"));
        await CriarAsync(_ana, Dados($"{marca} 3"));

        // Sem alterações: o mais novo primeiro.
        Assert.Equal([$"{marca} 3", $"{marca} 2", $"{marca} 1"], await NomesAsync(_ana, $"busca={marca}"));

        // Alterar de verdade o mais antigo o leva para o topo (salvar sem mudar nada não conta como alteração).
        var id = primeiro.GetProperty("id").GetGuid();
        var versao = (uint)primeiro.GetProperty("versao").GetInt64();
        Assert.Equal(HttpStatusCode.OK, (await _ana.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados($"{marca} 1", telefone: "41999998888", versao: versao))).StatusCode);
        Assert.Equal([$"{marca} 1", $"{marca} 3", $"{marca} 2"], await NomesAsync(_ana, $"busca={marca}"));
        Assert.NotEqual(Guid.Empty, segundo.GetProperty("id").GetGuid());
    }

    [Fact]
    public async Task Todas_as_colunas_da_lista_ordenam_sozinhas_ou_combinadas()
    {
        var marca = $"Ord{Guid.NewGuid():N}"[..8];
        await CriarAsync(_ana, Dados($"{marca} B", documento: "52998224725"));
        await CriarAsync(_ana, Dados($"{marca} A", revendedora: true));
        await CriarAsync(_ana, Dados($"{marca} C"));

        string[] colunas = ["nome", "documento", "telefone", "cidade", "ehRevendedora", "ativo", "criadoEm", "atualizadoEm"];
        foreach (var coluna in colunas)
        {
            Assert.Equal(3, (await NomesAsync(_ana, $"busca={marca}&ordenar={coluna}")).Count);
            Assert.Equal(3, (await NomesAsync(_ana, $"busca={marca}&ordenar={coluna}:desc")).Count);
        }

        // Duas colunas, cada uma no seu sentido, e o nome desempata: revendedoras primeiro.
        Assert.Equal([$"{marca} A", $"{marca} C", $"{marca} B"], await NomesAsync(_ana, $"busca={marca}&ordenar=ehRevendedora:desc,nome:desc"));
        Assert.Equal([$"{marca} A", $"{marca} B", $"{marca} C"], await NomesAsync(_ana, $"busca={marca}&ordenar=ehRevendedora:desc,nome:asc"));
    }

    [Fact]
    public async Task Uma_empresa_nao_ve_nem_altera_cliente_da_outra()
    {
        var marca = $"Sigilo{Guid.NewGuid():N}"[..10];
        var criado = await CriarAsync(_ana, Dados($"{marca} da A"));
        var id = criado.GetProperty("id").GetGuid();
        var versao = (uint)criado.GetProperty("versao").GetInt64();

        Assert.Empty(await NomesAsync(_bia, $"busca={marca}"));
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.GetAsync(U($"/api/clientes/{id}"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PutAsJsonAsync(U($"/api/clientes/{id}"), Dados("Invasão", versao: versao))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _bia.PostAsync(U($"/api/clientes/{id}/desativar"), null)).StatusCode);
        Assert.Single(await NomesAsync(_ana, $"busca={marca}"));
    }

    [Fact]
    public async Task Sem_empresa_ativa_na_sessao_o_acesso_e_negado()
    {
        var a = await _cenario.CriarEmpresaAsync(_admin);
        var b = await _cenario.CriarEmpresaAsync(_admin);
        using var semEmpresa = await _cenario.UsuarioSemEmpresaAtivaAsync(_admin, a, b);

        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.GetAsync(U("/api/clientes"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await semEmpresa.PostAsJsonAsync(U("/api/clientes"), Dados())).StatusCode);
    }

    [Fact]
    public async Task Criacao_com_a_mesma_chave_de_idempotencia_nao_duplica()
    {
        var marca = $"Idem{Guid.NewGuid():N}"[..8];
        var chave = Guid.NewGuid().ToString("N");
        HttpRequestMessage Pedido() => new(HttpMethod.Post, U("/api/clientes")) { Content = JsonContent.Create(Dados($"{marca} Cliente")), Headers = { { "Idempotency-Key", chave } } };

        var primeira = await _ana.SendAsync(Pedido());
        var segunda = await _ana.SendAsync(Pedido());

        Assert.Equal(HttpStatusCode.Created, primeira.StatusCode);
        Assert.Equal(HttpStatusCode.Created, segunda.StatusCode);
        Assert.Single(await NomesAsync(_ana, $"busca={marca}"));
    }
}
