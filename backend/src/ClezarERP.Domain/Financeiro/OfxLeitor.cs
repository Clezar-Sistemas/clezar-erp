using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace ClezarERP.Domain.Financeiro;

/// <summary>Um lançamento do extrato do banco: <c>Valor</c> com sinal (crédito positivo, débito negativo).</summary>
public sealed record TransacaoOfx(string Fitid, DateOnly Data, decimal Valor, string Descricao);

public sealed record ExtratoOfx(DateOnly? Inicio, DateOnly? Fim, IReadOnlyList<TransacaoOfx> Transacoes);

/// <summary>
/// Lê o extrato OFX que os bancos exportam, nas duas formas (a antiga, em SGML, sem tags de fechamento, e a em XML). Pega só o que a
/// conciliação usa: o período e, de cada lançamento, o identificador do banco (FITID), a data, o valor e a descrição.
/// </summary>
public static partial class OfxLeitor
{
    public static ExtratoOfx Ler(byte[] conteudo)
    {
        ArgumentNullException.ThrowIfNull(conteudo);
        return Ler(Decodificar(conteudo));
    }

    public static ExtratoOfx Ler(string texto)
    {
        ArgumentNullException.ThrowIfNull(texto);

        var transacoes = new List<TransacaoOfx>();
        foreach (Match bloco in BlocoDeLancamento().Matches(texto))
        {
            var corpo = bloco.Groups[1].Value;
            var fitid = Campo(corpo, "FITID");
            var data = Campo(corpo, "DTPOSTED");
            var valor = Campo(corpo, "TRNAMT");
            if (fitid is null || data is null || valor is null)
            {
                throw new FormatException("O arquivo tem um lançamento incompleto (faltam o identificador, a data ou o valor).");
            }

            transacoes.Add(new TransacaoOfx(
                fitid.Length > 100 ? fitid[..100] : fitid,
                Data(data) ?? throw new FormatException($"Data inválida no lançamento {fitid}."),
                Valor(valor) ?? throw new FormatException($"Valor inválido no lançamento {fitid}."),
                Descricao(corpo)));
        }

        if (transacoes.Count == 0)
        {
            throw new FormatException("Não encontrei lançamentos neste arquivo. Ele é um extrato OFX?");
        }

        return new ExtratoOfx(Campo(texto, "DTSTART") is { } inicio ? Data(inicio) : null, Campo(texto, "DTEND") is { } fim ? Data(fim) : null, transacoes);
    }

    private static string Decodificar(byte[] conteudo)
    {
        // O cabeçalho (ASCII) diz a codificação: os bancos antigos mandam "CHARSET:1252" (Latin-1); os novos, UTF-8.
        var cabecalho = Encoding.ASCII.GetString(conteudo, 0, Math.Min(conteudo.Length, 600));
        var latim = cabecalho.Contains("CHARSET:1252", StringComparison.OrdinalIgnoreCase) || cabecalho.Contains("ENCODING:USASCII", StringComparison.OrdinalIgnoreCase);
        return (latim ? Encoding.Latin1 : Encoding.UTF8).GetString(conteudo);
    }

    private static string Descricao(string bloco)
    {
        var texto = Campo(bloco, "MEMO") ?? Campo(bloco, "NAME") ?? "";
        texto = System.Net.WebUtility.HtmlDecode(texto).Trim();
        return texto.Length > 200 ? texto[..200] : texto;
    }

    /// <summary>O valor de uma tag, sem exigir a de fechamento: vai até o próximo "&lt;" ou fim de linha.</summary>
    private static string? Campo(string texto, string tag)
    {
        var achou = Regex.Match(texto, $@"<{tag}>\s*([^<\r\n]*)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(2));
        var valor = achou.Success ? achou.Groups[1].Value.Trim() : "";
        return valor.Length == 0 ? null : valor;
    }

    /// <summary>"20261116", "20261116120000" ou "20261116120000[-3:BRT]": vale o dia.</summary>
    private static DateOnly? Data(string texto) =>
        texto.Length >= 8 && DateOnly.TryParseExact(texto[..8], "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data) ? data : null;

    /// <summary>"-123.45" ou "-123,45".</summary>
    private static decimal? Valor(string texto) =>
        decimal.TryParse(texto.Replace(',', '.'), NumberStyles.Number | NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var valor) ? Math.Round(valor, 2) : null;

    [GeneratedRegex(@"<STMTTRN>(.*?)(?=</STMTTRN>|<STMTTRN>|</BANKTRANLIST>|</CCSTMTTRNRS>|</STMTTRNRS>|$)", RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.CultureInvariant, 2000)]
    private static partial Regex BlocoDeLancamento();
}
