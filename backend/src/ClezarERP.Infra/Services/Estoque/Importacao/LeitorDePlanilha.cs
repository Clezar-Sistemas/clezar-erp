using System.IO.Compression;
using System.Text;
using System.Xml;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>O arquivo não é uma planilha que se consiga ler. A mensagem é para a pessoa.</summary>
public sealed class PlanilhaInvalidaException(string mensagem) : Exception(mensagem);

/// <summary>Uma linha da planilha: o número dela no arquivo (a do cabeçalho é a 1) e as células, na ordem das colunas.</summary>
public sealed record LinhaDaPlanilha(int Numero, IReadOnlyList<string> Celulas);

/// <summary>
/// Lê CSV (separado por ponto e vírgula, vírgula ou tabulação; UTF-8 ou Windows-1252) e XLSX (a primeira aba; texto e números). Devolve
/// tudo como texto, sem interpretar: quem importa é que sabe o que cada coluna quer dizer.
/// </summary>
public static class LeitorDePlanilha
{
    private const long LimiteDoXmlDescompactado = 50L * 1024 * 1024;

    // Os limites abaixo valem enquanto se lê: o tamanho que o zip declara e o que ele de fato descompacta podem divergir, e uma única
    // célula "XFD1" faria cada linha virar uma lista de 16 mil textos vazios.
    private const int MaximoDeLinhasComConteudo = 20_000;

    private const int MaximoDeColunas = 500;

    private const int MaximoDeTextosCompartilhados = 200_000;

    private static readonly char[] Separadores = [';', ',', '\t'];

    public static IReadOnlyList<LinhaDaPlanilha> Ler(string nomeDoArquivo, byte[] dados)
    {
        ArgumentNullException.ThrowIfNull(dados);
        var nome = (nomeDoArquivo ?? "").Trim().ToLowerInvariant();
        if (nome.EndsWith(".xlsx", StringComparison.Ordinal))
        {
            return LerXlsx(dados);
        }

        if (nome.EndsWith(".csv", StringComparison.Ordinal) || nome.EndsWith(".txt", StringComparison.Ordinal))
        {
            return LerCsv(dados);
        }

        throw new PlanilhaInvalidaException("Envie um arquivo .csv ou .xlsx.");
    }

    public static IReadOnlyList<LinhaDaPlanilha> LerCsv(byte[] dados)
    {
        string texto;
        try
        {
            texto = new UTF8Encoding(false, true).GetString(dados);
        }
        catch (DecoderFallbackException)
        {
            // Planilha salva pelo Excel em português costuma sair em Windows-1252: o Latin-1 lê igual para letras e acentos.
            texto = Encoding.Latin1.GetString(dados);
        }

        texto = texto.TrimStart('﻿');
        var primeiraLinha = texto.Split('\n', 2)[0];
        var separador = Separadores.MaxBy(c => primeiraLinha.Count(x => x == c));
        if (!primeiraLinha.Contains(separador, StringComparison.Ordinal))
        {
            separador = ';';
        }

        var linhas = new List<LinhaDaPlanilha>();
        var celulas = new List<string>();
        var celula = new StringBuilder();
        var entreAspas = false;
        var numero = 1;
        var temConteudo = false;

        void FecharCelula()
        {
            celulas.Add(celula.ToString().Trim());
            celula.Clear();
        }

        void FecharLinha()
        {
            FecharCelula();
            if (temConteudo || celulas.Any(c => c.Length > 0))
            {
                linhas.Add(new LinhaDaPlanilha(numero, [.. celulas]));
            }

            celulas = [];
            temConteudo = false;
            numero++;
        }

        for (var i = 0; i < texto.Length; i++)
        {
            var c = texto[i];
            if (entreAspas)
            {
                if (c == '"' && i + 1 < texto.Length && texto[i + 1] == '"')
                {
                    celula.Append('"');
                    i++;
                }
                else if (c == '"')
                {
                    entreAspas = false;
                }
                else
                {
                    celula.Append(c);
                }

                continue;
            }

            switch (c)
            {
                case '"':
                    entreAspas = true;
                    temConteudo = true;
                    break;
                case var s when s == separador:
                    FecharCelula();
                    break;
                case '\r':
                    break;
                case '\n':
                    FecharLinha();
                    break;
                default:
                    celula.Append(c);
                    break;
            }
        }

        if (entreAspas)
        {
            throw new PlanilhaInvalidaException("O arquivo tem um campo com aspas que não fecha.");
        }

        if (celula.Length > 0 || celulas.Count > 0)
        {
            FecharLinha();
        }

        return linhas;
    }

    public static IReadOnlyList<LinhaDaPlanilha> LerXlsx(byte[] dados)
    {
        try
        {
            using var zip = new ZipArchive(new MemoryStream(dados), ZipArchiveMode.Read);
            var aba = zip.Entries.Where(e => e.FullName.StartsWith("xl/worksheets/sheet", StringComparison.Ordinal) && e.FullName.EndsWith(".xml", StringComparison.Ordinal)).OrderBy(e => e.FullName, StringComparer.Ordinal).FirstOrDefault()
                ?? throw new PlanilhaInvalidaException("O arquivo .xlsx não tem nenhuma aba.");
            if (aba.Length > LimiteDoXmlDescompactado)
            {
                throw new PlanilhaInvalidaException("A planilha é grande demais.");
            }

            var textos = LerTextosCompartilhados(zip);
            return LerAba(aba, textos);
        }
        catch (InvalidDataException)
        {
            throw new PlanilhaInvalidaException("O arquivo não é um .xlsx válido.");
        }
        catch (XmlException)
        {
            throw new PlanilhaInvalidaException("O arquivo .xlsx está corrompido.");
        }
    }

    private static List<string> LerTextosCompartilhados(ZipArchive zip)
    {
        var textos = new List<string>();
        var entrada = zip.GetEntry("xl/sharedStrings.xml");
        if (entrada is null)
        {
            return textos;
        }

        if (entrada.Length > LimiteDoXmlDescompactado)
        {
            throw new PlanilhaInvalidaException("A planilha é grande demais.");
        }

        using var leitor = XmlReader.Create(new FluxoLimitadoStream(entrada.Open(), LimiteDoXmlDescompactado), ConfiguracaoSegura());
        StringBuilder? atual = null;

        // ReadElementContentAsString já avança o leitor: por isso o laço só chama Read nos casos em que ele não andou sozinho.
        leitor.Read();
        while (!leitor.EOF)
        {
            if (leitor is { NodeType: XmlNodeType.Element, LocalName: "si" })
            {
                atual = new StringBuilder();
                leitor.Read();
            }
            else if (leitor is { NodeType: XmlNodeType.Element, LocalName: "t" } && atual is not null)
            {
                atual.Append(leitor.ReadElementContentAsString());
            }
            else if (leitor is { NodeType: XmlNodeType.EndElement, LocalName: "si" } && atual is not null)
            {
                if (textos.Count >= MaximoDeTextosCompartilhados)
                {
                    throw new PlanilhaInvalidaException("A planilha é grande demais.");
                }

                textos.Add(atual.ToString());
                atual = null;
                leitor.Read();
            }
            else
            {
                leitor.Read();
            }
        }

        return textos;
    }

    private static List<LinhaDaPlanilha> LerAba(ZipArchiveEntry aba, List<string> textos)
    {
        var linhas = new List<LinhaDaPlanilha>();
        using var leitor = XmlReader.Create(new FluxoLimitadoStream(aba.Open(), LimiteDoXmlDescompactado), ConfiguracaoSegura());
        while (leitor.Read())
        {
            if (leitor is not { NodeType: XmlNodeType.Element, LocalName: "row" })
            {
                continue;
            }

            var numero = int.TryParse(leitor.GetAttribute("r"), out var n) ? n : linhas.Count + 1;
            var celulas = new List<string>();
            using var linha = leitor.ReadSubtree();
            linha.Read();
            while (linha.Read())
            {
                if (linha is not { NodeType: XmlNodeType.Element, LocalName: "c" })
                {
                    continue;
                }

                var coluna = IndiceDaColuna(linha.GetAttribute("r"), celulas.Count);
                if (coluna >= MaximoDeColunas)
                {
                    throw new PlanilhaInvalidaException($"A planilha usa colunas demais (o limite é {MaximoDeColunas}).");
                }

                var tipo = linha.GetAttribute("t");
                string valor = "";
                using var celula = linha.ReadSubtree();
                celula.Read();
                while (!celula.EOF)
                {
                    if (celula is { NodeType: XmlNodeType.Element, LocalName: "v" })
                    {
                        valor = celula.ReadElementContentAsString();
                    }
                    else if (celula is { NodeType: XmlNodeType.Element, LocalName: "t" })
                    {
                        valor += celula.ReadElementContentAsString();
                    }
                    else
                    {
                        celula.Read();
                    }
                }

                if (tipo == "s" && int.TryParse(valor, out var indice) && indice >= 0 && indice < textos.Count)
                {
                    valor = textos[indice];
                }
                else if (tipo == "b")
                {
                    valor = valor == "1" ? "sim" : "não";
                }

                while (celulas.Count < coluna)
                {
                    celulas.Add("");
                }

                celulas.Add(valor.Trim());
            }

            if (celulas.Any(c => c.Length > 0))
            {
                if (linhas.Count >= MaximoDeLinhasComConteudo)
                {
                    throw new PlanilhaInvalidaException($"A planilha tem linhas demais (o limite é {MaximoDeLinhasComConteudo}).");
                }

                linhas.Add(new LinhaDaPlanilha(numero, celulas));
            }
        }

        return linhas;
    }

    /// <summary>"C5" → 2 (a coluna C é a terceira). Sem referência, a próxima coluna.</summary>
    private static int IndiceDaColuna(string? referencia, int padrao)
    {
        if (string.IsNullOrEmpty(referencia))
        {
            return padrao;
        }

        var indice = 0;
        foreach (var c in referencia.TakeWhile(char.IsAsciiLetter))
        {
            indice = (indice * 26) + (char.ToUpperInvariant(c) - 'A' + 1);
        }

        return indice == 0 ? padrao : indice - 1;
    }

    private static XmlReaderSettings ConfiguracaoSegura() => new() { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null, IgnoreWhitespace = true };
}

/// <summary>Lê de outro fluxo e falha ao passar do limite, valendo o que de fato foi descompactado, não o tamanho que o arquivo declara.</summary>
public sealed class FluxoLimitadoStream(Stream interno, long limite) : Stream
{
    private long _lidos;

    public override bool CanRead => true;

    public override bool CanSeek => false;

    public override bool CanWrite => false;

    public override long Length => throw new NotSupportedException();

    public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }

    public override int Read(byte[] buffer, int offset, int count) => Contar(interno.Read(buffer, offset, count));

    public override int Read(Span<byte> buffer) => Contar(interno.Read(buffer));

    public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default) =>
        Contar(await interno.ReadAsync(buffer, cancellationToken));

    private int Contar(int lidos)
    {
        _lidos += lidos;
        return _lidos > limite ? throw new PlanilhaInvalidaException("A planilha é grande demais.") : lidos;
    }

    public override void Flush()
    {
    }

    public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();

    public override void SetLength(long value) => throw new NotSupportedException();

    public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            interno.Dispose();
        }

        base.Dispose(disposing);
    }
}
