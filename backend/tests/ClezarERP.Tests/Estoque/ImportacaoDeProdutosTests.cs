using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Application.Estoque.Produtos;
using ClezarERP.Infra.Services.Estoque.Importacao;
using ClezarERP.Tests.Infra;

namespace ClezarERP.Tests.Estoque;

public sealed class LeitorDePlanilhaTests
{
    [Fact]
    public void Csv_com_ponto_e_virgula_aspas_quebra_de_linha_e_bom()
    {
        var bytes = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes("nome;marca\r\n\"Pijama; longo\";\"Ana \"\"X\"\"\"\r\n\"Duas\nlinhas\";B\r\n\r\n")).ToArray();

        var linhas = LeitorDePlanilha.LerCsv(bytes);

        Assert.Equal(3, linhas.Count);
        Assert.Equal(["nome", "marca"], linhas[0].Celulas);
        Assert.Equal(["Pijama; longo", "Ana \"X\""], linhas[1].Celulas);
        Assert.Equal(["Duas\nlinhas", "B"], linhas[2].Celulas);
        Assert.Equal([1, 2, 3], linhas.Select(l => l.Numero));
    }

    [Fact]
    public void Csv_por_virgula_ou_tabulacao_e_em_windows_1252()
    {
        var latin = Encoding.Latin1.GetBytes("nome,marca\nCamisola Verão,Sônia\n");
        var tabulado = Encoding.UTF8.GetBytes("nome\tmarca\nA\tB\n");

        Assert.Equal(["Camisola Verão", "Sônia"], LeitorDePlanilha.LerCsv(latin)[1].Celulas);
        Assert.Equal(["A", "B"], LeitorDePlanilha.LerCsv(tabulado)[1].Celulas);
    }

    [Fact]
    public void Csv_com_aspas_abertas_e_recusado_e_extensao_desconhecida_tambem()
    {
        Assert.Throws<PlanilhaInvalidaException>(() => LeitorDePlanilha.LerCsv(Encoding.UTF8.GetBytes("nome\n\"aberta")));
        Assert.Throws<PlanilhaInvalidaException>(() => LeitorDePlanilha.Ler("produtos.pdf", [1, 2, 3]));
        Assert.Throws<PlanilhaInvalidaException>(() => LeitorDePlanilha.Ler("produtos.xlsx", [1, 2, 3]));
    }

    [Fact]
    public void Xlsx_le_texto_compartilhado_numero_e_celula_pulada()
    {
        var xlsx = MontarXlsx(["nome", "preco", "marca"], [["Pijama", "12.5", "Alfa"]], pularColuna: true);

        var linhas = LeitorDePlanilha.Ler("modelo.xlsx", xlsx);

        Assert.Equal(["nome", "preco", "marca"], linhas[0].Celulas);
        Assert.Equal("Pijama", linhas[1].Celulas[0]);
        Assert.Equal("12.5", linhas[1].Celulas[1]);
    }

    [Fact]
    public void Xlsx_com_celula_em_coluna_distante_e_recusado_em_vez_de_alocar_milhares_de_colunas()
    {
        var xlsx = MontarXlsxBruto("<row r=\"1\"><c r=\"XFD1\" t=\"inlineStr\"><is><t>x</t></is></c></row>");

        Assert.Throws<PlanilhaInvalidaException>(() => LeitorDePlanilha.Ler("p.xlsx", xlsx));
    }

    [Fact]
    public void Xlsx_com_linhas_demais_e_recusado_e_o_limite_ainda_aceita_o_que_cabe()
    {
        static string Linhas(int quantidade) => string.Concat(Enumerable.Range(1, quantidade).Select(n => $"<row r=\"{n}\"><c r=\"A{n}\" t=\"inlineStr\"><is><t>x</t></is></c></row>"));

        Assert.Equal(20_000, LeitorDePlanilha.Ler("p.xlsx", MontarXlsxBruto(Linhas(20_000))).Count);
        Assert.Throws<PlanilhaInvalidaException>(() => LeitorDePlanilha.Ler("p.xlsx", MontarXlsxBruto(Linhas(20_001))));
    }

    [Fact]
    public void Fluxo_limitado_falha_ao_passar_do_que_foi_de_fato_lido()
    {
        using var fluxo = new FluxoLimitadoStream(new MemoryStream(new byte[100]), 10);
        var buffer = new byte[64];

        Assert.Throws<PlanilhaInvalidaException>(() => fluxo.Read(buffer, 0, buffer.Length));
    }

    private static byte[] MontarXlsxBruto(string linhasXml)
    {
        using var memoria = new MemoryStream();
        using (var zip = new ZipArchive(memoria, ZipArchiveMode.Create, true))
        {
            using var escritor = new StreamWriter(zip.CreateEntry("xl/worksheets/sheet1.xml").Open(), new UTF8Encoding(false));
            escritor.Write($"<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>{linhasXml}</sheetData></worksheet>");
        }

        return memoria.ToArray();
    }

    /// <summary>Um .xlsx mínimo: o texto do cabeçalho em strings compartilhadas e o das linhas em texto direto, números como números.</summary>
    internal static byte[] MontarXlsx(string[] cabecalho, string[][] linhas, bool pularColuna = false)
    {
        using var memoria = new MemoryStream();
        using (var zip = new ZipArchive(memoria, ZipArchiveMode.Create, true))
        {
            void Escrever(string caminho, string conteudo)
            {
                using var escritor = new StreamWriter(zip.CreateEntry(caminho).Open(), new UTF8Encoding(false));
                escritor.Write(conteudo);
            }

            Escrever("xl/sharedStrings.xml", $"<?xml version=\"1.0\" encoding=\"UTF-8\"?><sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">{string.Concat(cabecalho.Select(c => $"<si><t>{c}</t></si>"))}</sst>");
            var sb = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData>");
            sb.Append("<row r=\"1\">");
            for (var i = 0; i < cabecalho.Length; i++)
            {
                sb.Append($"<c r=\"{(char)('A' + i)}1\" t=\"s\"><v>{i}</v></c>");
            }

            sb.Append("</row>");
            for (var l = 0; l < linhas.Length; l++)
            {
                sb.Append($"<row r=\"{l + 2}\">");
                for (var i = 0; i < linhas[l].Length; i++)
                {
                    var valor = linhas[l][i];
                    sb.Append(decimal.TryParse(valor, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out _) && pularColuna || i == 1 && valor.Contains('.', StringComparison.Ordinal)
                        ? $"<c r=\"{(char)('A' + i)}{l + 2}\"><v>{valor}</v></c>"
                        : $"<c r=\"{(char)('A' + i)}{l + 2}\" t=\"inlineStr\"><is><t>{valor}</t></is></c>");
                }

                sb.Append("</row>");
            }

            sb.Append("</sheetData></worksheet>");
            Escrever("xl/worksheets/sheet1.xml", sb.ToString());
        }

        return memoria.ToArray();
    }
}

/// <summary>Importação de produtos por planilha: o que grava, o que só valida, o relatório de erros e o isolamento entre empresas.</summary>
[Collection(PostgresCollection.Nome)]
public sealed class ImportacaoDeProdutosTests(PostgresFixture postgres) : IAsyncLifetime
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

    [Fact]
    public async Task Arquivo_gigante_e_recusado_antes_de_decodificar()
    {
        var resposta = await _ana.PostAsJsonAsync(U("/api/estoque/produtos/importacao/leitura"), new { nomeDoArquivo = "p.csv", dadosBase64 = new string('A', 8 * 1024 * 1024) });

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains("passa de 5 MB", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    private static Uri U(string caminho) => new(caminho, UriKind.Relative);

    private static async Task<JsonElement> CorpoAsync(HttpResponseMessage r) => await r.Content.ReadFromJsonAsync<JsonElement>();

    private static async Task<string> GradeAsync(HttpClient c, string nome = "Adulto")
    {
        var r = await c.PostAsJsonAsync(U("/api/estoque/grades"), new { nome, tamanhos = new[] { new { id = (Guid?)null, nome = "P" }, new { id = (Guid?)null, nome = "M" }, new { id = (Guid?)null, nome = "GG" } } });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return nome;
    }

    /// <summary>O caminho da tela: lê o arquivo e importa as linhas lidas. Arquivo recusado devolve a resposta da leitura.</summary>
    private static async Task<HttpResponseMessage> EnviarAsync(HttpClient c, string arquivo, byte[] dados, bool apenasValidar = false, bool criarCadastros = true)
    {
        var leitura = await c.PostAsJsonAsync(U("/api/estoque/produtos/importacao/leitura"), new { nomeDoArquivo = arquivo, dadosBase64 = Convert.ToBase64String(dados) });
        if (!leitura.IsSuccessStatusCode)
        {
            return leitura;
        }

        var linhas = (await CorpoAsync(leitura)).GetProperty("linhas");
        return await c.PostAsJsonAsync(U("/api/estoque/produtos/importacao"), new { linhas, apenasValidar, criarCadastros });
    }

    private static Task<HttpResponseMessage> EnviarCsvAsync(HttpClient c, string csv, bool apenasValidar = false) => EnviarAsync(c, "produtos.csv", Encoding.UTF8.GetBytes(csv), apenasValidar);

    private const string Cabecalho = "referencia;nome;marca;categoria;colecao;composicao;fechado;grade;preco_varejo;preco_atacado;custo;estoque_p;estoque_m;estoque_gg";

    private static async Task<int> TotalDeProdutosAsync(HttpClient c) => (await CorpoAsync(await c.GetAsync(U("/api/estoque/produtos")))).GetProperty("total").GetInt32();

    [Fact]
    public async Task Importa_produtos_cria_o_que_falta_e_grava_o_estoque_inicial_por_tamanho()
    {
        var grade = await GradeAsync(_ana);
        var csv = $"{Cabecalho}\nPJ-001;Pijama Longo;Alfa;Adulto;Verão 27;Algodão;sim;{grade};89,90;69,90;35,50;5;3;\nPJ-002;Pijama Curto;Alfa;Adulto;;;não;{grade};59,90;45;;;;2\n";

        var resposta = await EnviarCsvAsync(_ana, csv);

        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        var corpo = await CorpoAsync(resposta);
        Assert.Equal((2, 2, true), (corpo.GetProperty("linhas").GetInt32(), corpo.GetProperty("importados").GetInt32(), corpo.GetProperty("aplicada").GetBoolean()));
        Assert.Empty(corpo.GetProperty("erros").EnumerateArray());
        Assert.Equal([("marca", 1), ("categoria", 1), ("colecao", 1), ("composicao", 1)], Criados(corpo));

        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos?ordenar=referencia")));
        Assert.Equal(["PJ-001", "PJ-002"], lista.GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("referencia").GetString()));
        var primeiro = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/produtos/{lista.GetProperty("itens")[0].GetProperty("id").GetGuid()}")));
        Assert.Equal((89.90m, 69.90m, 35.50m, true), (primeiro.GetProperty("precoVarejo").GetDecimal(), primeiro.GetProperty("precoAtacado").GetDecimal(), primeiro.GetProperty("custo").GetDecimal(), primeiro.GetProperty("fechado").GetBoolean()));
        Assert.Equal([5, 3, 0], primeiro.GetProperty("skus").EnumerateArray().Select(s => s.GetProperty("saldo").GetInt32()));
    }

    [Fact]
    public async Task Apenas_validar_confere_e_nao_grava_nada_nem_o_que_seria_criado()
    {
        var grade = await GradeAsync(_ana);
        var csv = $"{Cabecalho}\nPJ-001;Pijama;MarcaNova;;;;não;{grade};50;40;;1;;\n";

        var corpo = await CorpoAsync(await EnviarCsvAsync(_ana, csv, apenasValidar: true));

        Assert.Equal((1, false), (corpo.GetProperty("importados").GetInt32(), corpo.GetProperty("aplicada").GetBoolean()));
        Assert.Empty(Criados(corpo));
        Assert.Equal(0, await TotalDeProdutosAsync(_ana));
        Assert.Equal(0, (await CorpoAsync(await _ana.GetAsync(U("/api/estoque/marcas")))).GetProperty("total").GetInt32());
    }

    [Fact]
    public async Task Com_erro_em_qualquer_linha_nada_e_gravado_e_o_relatorio_diz_linha_e_coluna()
    {
        var grade = await GradeAsync(_ana);
        await EnviarCsvAsync(_ana, $"{Cabecalho}\nJA-1;Existente;Alfa;;;;não;{grade};10;8;;;;\n");
        var csv = string.Join('\n',
            Cabecalho,
            $"OK-1;Válido;Alfa;;;;não;{grade};50;40;;1;;",
            $"JA-1;Repetida do banco;Alfa;;;;não;{grade};50;40;;;;",
            "OK-2;Sem grade;Alfa;;;;não;Inexistente;50;40;;;;",
            $"OK-3;Preço ruim;Alfa;;;;não;{grade};abc;40;;;;",
            $"OK-4;Tamanho fora;Alfa;;;;talvez;{grade};50;40;;;;-2;",
            $"OK-1;Repetida na planilha;Alfa;;;;não;{grade};50;40;;;;");
        var antes = await TotalDeProdutosAsync(_ana);

        var corpo = await CorpoAsync(await EnviarCsvAsync(_ana, csv));

        Assert.False(corpo.GetProperty("aplicada").GetBoolean());
        Assert.Equal(6, corpo.GetProperty("linhas").GetInt32());
        var erros = corpo.GetProperty("erros").EnumerateArray().Select(e => (e.GetProperty("linha").GetInt32(), e.GetProperty("coluna").GetString())).ToList();
        Assert.Contains((3, "referencia"), erros);
        Assert.Contains((4, "grade"), erros);
        Assert.Contains((5, "preco_varejo"), erros);
        Assert.Contains((6, "fechado"), erros);
        Assert.Contains((6, "estoque_gg"), erros);
        Assert.Contains((7, "referencia"), erros);
        Assert.Equal(1, corpo.GetProperty("importados").GetInt32());
        Assert.Equal(antes, await TotalDeProdutosAsync(_ana));
    }

    [Fact]
    public async Task Referencia_vazia_gera_a_automatica_em_sequencia()
    {
        var grade = await GradeAsync(_ana);
        var csv = $"{Cabecalho}\n;Sem ref 1;Alfa;;;;não;{grade};10;8;;;;\n;Sem ref 2;Alfa;;;;não;{grade};10;8;;;;\n";

        var corpo = await CorpoAsync(await EnviarCsvAsync(_ana, csv));

        Assert.True(corpo.GetProperty("aplicada").GetBoolean());
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos?ordenar=referencia")));
        Assert.Equal(["REF-00001", "REF-00002"], lista.GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("referencia").GetString()));
    }

    [Theory]
    [InlineData("nome;marca\nA;B\n", "Faltam colunas")]
    [InlineData("nome;marca;grade;preco_varejo;preco_atacado;cor\nA;B;C;1;1;x\n", "Coluna desconhecida")]
    [InlineData("nome;nome;marca;grade;preco_varejo;preco_atacado\nA;A;B;C;1;1\n", "repetidas")]
    [InlineData("nome;marca;grade;preco_varejo;preco_atacado\n", "só tem o cabeçalho")]
    [InlineData("", "vazio")]
    public async Task Arquivo_ou_cabecalho_que_nao_serve_volta_400_com_o_motivo(string csv, string trecho)
    {
        var resposta = await EnviarCsvAsync(_ana, csv);

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains(trecho, await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Planilha_com_mais_de_2000_linhas_e_recusada()
    {
        var grade = await GradeAsync(_ana);
        var linhas = Enumerable.Range(1, 2001).Select(i => $"P{i};Produto {i};Alfa;;;;não;{grade};10;8;;;;");

        var resposta = await EnviarCsvAsync(_ana, Cabecalho + "\n" + string.Join('\n', linhas));

        Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
        Assert.Contains("2000", await resposta.Content.ReadAsStringAsync(), StringComparison.Ordinal);
        Assert.Equal(0, await TotalDeProdutosAsync(_ana));
    }

    [Fact]
    public async Task Importa_xlsx_e_csv_em_windows_1252_com_cabecalho_com_acento()
    {
        var grade = await GradeAsync(_ana);
        var xlsx = LeitorDePlanilhaTests.MontarXlsx(["Nome", "Marca", "Grade", "Preço Varejo", "Preço Atacado"], [["Pijama X", "Alfa", grade, "89.9", "70"]]);
        var latin = Encoding.Latin1.GetBytes($"Nome;Marca;Grade;Preço Varejo;Preço Atacado\nCamisola Verão;Sônia;{grade};59,90;45,00\n");

        var respostaXlsx = await EnviarAsync(_ana, "modelo.xlsx", xlsx);
        var respostaCsv = await EnviarAsync(_ana, "modelo.csv", latin);
        Assert.True(respostaXlsx.IsSuccessStatusCode, await respostaXlsx.Content.ReadAsStringAsync());
        Assert.True(respostaCsv.IsSuccessStatusCode, await respostaCsv.Content.ReadAsStringAsync());
        var deXlsx = await CorpoAsync(respostaXlsx);
        var deCsv = await CorpoAsync(respostaCsv);

        Assert.True(deXlsx.GetProperty("aplicada").GetBoolean());
        Assert.True(deCsv.GetProperty("aplicada").GetBoolean());
        var nomes = (await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos")))).GetProperty("itens").EnumerateArray().Select(p => p.GetProperty("nome").GetString()).Order().ToList();
        Assert.Equal(["Camisola Verão", "Pijama X"], nomes);
    }

    [Fact]
    public async Task Cada_empresa_importa_e_ve_so_os_seus_e_a_mesma_referencia_vale_nas_duas()
    {
        var gradeAna = await GradeAsync(_ana);
        var gradeBia = await GradeAsync(_bia);

        var daAna = await CorpoAsync(await EnviarCsvAsync(_ana, $"{Cabecalho}\nPJ-1;Da Ana;Alfa;;;;não;{gradeAna};10;8;;;;\n"));
        var daBia = await CorpoAsync(await EnviarCsvAsync(_bia, $"{Cabecalho}\nPJ-1;Da Bia;Alfa;;;;não;{gradeBia};10;8;;;;\n"));
        var outraGrade = await CorpoAsync(await EnviarCsvAsync(_ana, $"{Cabecalho}\nPJ-9;Da Ana;Alfa;;;;não;GradeDaBia;10;8;;;;\n"));

        Assert.True(daAna.GetProperty("aplicada").GetBoolean());
        Assert.True(daBia.GetProperty("aplicada").GetBoolean());
        Assert.False(outraGrade.GetProperty("aplicada").GetBoolean());
        Assert.Equal(1, await TotalDeProdutosAsync(_ana));
        Assert.Equal(1, await TotalDeProdutosAsync(_bia));
    }

    private static List<(int Linha, string? Coluna, string? Sugestao)> Problemas(JsonElement corpo, string lista) =>
        [.. corpo.GetProperty(lista).EnumerateArray().Select(e => (e.GetProperty("linha").GetInt32(), e.GetProperty("coluna").GetString(), e.GetProperty("sugestao").GetString()))];

    [Fact]
    public async Task Sem_criar_cadastros_o_que_nao_existe_e_erro_com_sugestao_do_nome_parecido()
    {
        var grade = await GradeAsync(_ana);
        await EnviarCsvAsync(_ana, $"{Cabecalho}\nPJ-1;Primeiro;Alfa;;Inverno 2027;;não;{grade};10;8;;;;\n");
        var csv = $"{Cabecalho}\nPJ-2;Segundo;Alfa;;Inverno 27;;não;Adlto;10;8;;;;\n";

        var corpo = await CorpoAsync(await EnviarAsync(_ana, "p.csv", Encoding.UTF8.GetBytes(csv), criarCadastros: false));

        Assert.False(corpo.GetProperty("aplicada").GetBoolean());
        Assert.Contains((2, "colecao", "Inverno 2027"), Problemas(corpo, "erros"));
        Assert.Contains((2, "grade", "Adulto"), Problemas(corpo, "erros"));
        var novo = Assert.Single(corpo.GetProperty("novos").EnumerateArray());
        Assert.Equal(("colecao", "Inverno 27", 1, "Inverno 2027"), (novo.GetProperty("coluna").GetString(), novo.GetProperty("nome").GetString(), novo.GetProperty("produtos").GetInt32(), novo.GetProperty("parecido").GetString()));
        Assert.Equal(1, await TotalDeProdutosAsync(_ana));
    }

    [Fact]
    public async Task Valores_estranhos_viram_aviso_e_nao_impedem_a_importacao()
    {
        var grade = await GradeAsync(_ana);
        var csv = $"{Cabecalho}\nPJ-1;Igual;Alfa;;;;não;{grade};10;12;20;;;\nPJ-2;igual;Alfa;;;;não;{grade};10;8;;;;\n";

        var corpo = await CorpoAsync(await EnviarCsvAsync(_ana, csv));

        Assert.True(corpo.GetProperty("aplicada").GetBoolean());
        var avisos = Problemas(corpo, "avisos").Select(a => (a.Linha, a.Coluna)).ToList();
        Assert.Equal([(2, "nome"), (2, "preco_atacado"), (2, "custo"), (3, "nome")], avisos);
    }

    [Fact]
    public async Task As_opcoes_trazem_os_cadastros_ativos_da_empresa_com_os_tamanhos_na_ordem_da_grade()
    {
        var grade = await GradeAsync(_ana);
        await EnviarCsvAsync(_ana, $"{Cabecalho}\nPJ-1;Um;Alfa;;Verão;;não;{grade};10;8;;;;\n");

        var daAna = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos/importacao/opcoes")));
        var daBia = await CorpoAsync(await _bia.GetAsync(U("/api/estoque/produtos/importacao/opcoes")));

        Assert.Equal(["P", "M", "GG"], daAna.GetProperty("grades")[0].GetProperty("tamanhos").EnumerateArray().Select(t => t.GetString()));
        Assert.Equal("Alfa", daAna.GetProperty("cadastros").GetProperty("marca")[0].GetString());
        Assert.Equal("Verão", daAna.GetProperty("cadastros").GetProperty("colecao")[0].GetString());
        Assert.Equal(0, daBia.GetProperty("cadastros").GetProperty("marca").GetArrayLength());
    }

    private static List<(string? Coluna, int Quantidade)> Criados(JsonElement corpo) =>
        [.. corpo.GetProperty("criados").EnumerateArray().Select(c => (c.GetProperty("coluna").GetString(), c.GetProperty("quantidade").GetInt32()))];

    [Fact]
    public async Task Categoria_com_maior_cria_so_os_niveis_que_faltam_e_o_caminho_acha_a_certa()
    {
        var grade = await GradeAsync(_ana);
        var cab = "nome;marca;categoria;grade;preco_varejo;preco_atacado";

        var primeira = await CorpoAsync(await EnviarCsvAsync(_ana, $"{cab}\nUm;Alfa;Adulto>Inverno>Curto;{grade};10;8\nDois;Alfa;adulto > Inverno > Longo;{grade};10;8\n"));
        var segunda = await CorpoAsync(await EnviarAsync(_ana, "p.csv", Encoding.UTF8.GetBytes($"{cab}\nTrês;Alfa;Curto;{grade};10;8\nQuatro;Alfa;Adulto>Inverno;{grade};10;8\n"), criarCadastros: false));

        Assert.Equal([("marca", 1), ("categoria", 4)], Criados(primeira));
        Assert.True(segunda.GetProperty("aplicada").GetBoolean(), segunda.ToString());
        var opcoes = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos/importacao/opcoes")));
        Assert.Equal(["Adulto", "Adulto>Inverno", "Adulto>Inverno>Curto", "Adulto>Inverno>Longo"], opcoes.GetProperty("cadastros").GetProperty("categoria").EnumerateArray().Select(c => c.GetString()));
    }

    [Fact]
    public async Task Selos_separados_por_ponto_e_virgula_e_preco_por_tamanho_sao_gravados()
    {
        var grade = await GradeAsync(_ana);
        var csv = $"nome;marca;grade;preco_varejo;preco_atacado;selos;preco_varejo_gg;preco_atacado_gg\nUm;Alfa;{grade};50;40;\"Novo; Brilha\";60;45\n";

        var corpo = await CorpoAsync(await EnviarCsvAsync(_ana, csv));

        Assert.True(corpo.GetProperty("aplicada").GetBoolean(), corpo.ToString());
        Assert.Contains(("selos", 2), Criados(corpo));
        Assert.Equal(2, corpo.GetProperty("produtos")[0].GetProperty("linha").GetInt32());
        Assert.NotEqual(Guid.Empty, corpo.GetProperty("produtos")[0].GetProperty("id").GetGuid());
        var lista = await CorpoAsync(await _ana.GetAsync(U("/api/estoque/produtos")));
        var produto = await CorpoAsync(await _ana.GetAsync(U($"/api/estoque/produtos/{lista.GetProperty("itens")[0].GetProperty("id").GetGuid()}")));
        Assert.Equal(2, produto.GetProperty("selos").GetArrayLength());
        Assert.True(produto.GetProperty("precoPorTamanho").GetBoolean());
        var gg = produto.GetProperty("skus").EnumerateArray().Single(k => k.GetProperty("tamanho").GetString() == "GG");
        Assert.Equal((60m, 45m), (gg.GetProperty("precoVarejo").GetDecimal(), gg.GetProperty("precoAtacado").GetDecimal()));
    }

    /// <summary>Campo novo no produto tem de dizer se entra na planilha: sem a anotação, ele ficaria de fora sem ninguém perceber.</summary>
    [Theory]
    [InlineData(typeof(ProdutoRequest))]
    [InlineData(typeof(EstoqueInicialRequest))]
    [InlineData(typeof(PrecoDoTamanhoRequest))]
    public void Todo_campo_do_pedido_diz_se_entra_na_importacao(Type tipo)
    {
        var semDecisao = tipo.GetProperties()
            .Where(p => p.Name != "Tamanho")
            .Where(p => !p.IsDefined(typeof(ImportavelAttribute), false) && !p.IsDefined(typeof(ImportavelPorTamanhoAttribute), false)
                && !p.IsDefined(typeof(LigadoQuandoHouverAttribute), false) && !p.IsDefined(typeof(ForaDaImportacaoAttribute), false))
            .Select(p => p.Name)
            .ToList();

        Assert.True(semDecisao.Count == 0, $"Anote com [Importavel] ou [ForaDaImportacao]: {string.Join(", ", semDecisao)}");
    }
}
