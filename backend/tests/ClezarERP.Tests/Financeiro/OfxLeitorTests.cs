using System.Text;
using ClezarERP.Domain.Financeiro;

namespace ClezarERP.Tests.Financeiro;

/// <summary>A leitura do extrato OFX: o formato antigo (SGML, sem tags de fechamento) e o XML, datas com fuso, vírgula decimal e acentos.</summary>
public sealed class OfxLeitorTests
{
    private const string Sgml = """
        OFXHEADER:100
        DATA:OFXSGML
        VERSION:102
        ENCODING:USASCII
        CHARSET:1252

        <OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
        <DTSTART>20261101000000[-3:BRT]
        <DTEND>20261120000000[-3:BRT]
        <STMTTRN>
        <TRNTYPE>CREDIT
        <DTPOSTED>20261116120000[-3:BRT]
        <TRNAMT>288.00
        <FITID>2026111601
        <MEMO>CRED STONE PAGAMENTOS
        </STMTTRN>
        <STMTTRN>
        <TRNTYPE>DEBIT
        <DTPOSTED>20261117
        <TRNAMT>-1.234,56
        <FITID>2026111702
        <NAME>PAGTO ALUGUEL
        </STMTTRN>
        </BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>
        """;

    [Fact]
    public void Le_o_formato_sgml_com_periodo_datas_com_fuso_e_sinal_do_valor()
    {
        var extrato = OfxLeitor.Ler(Sgml.Replace("-1.234,56", "-1234,56"));

        Assert.Equal(new DateOnly(2026, 11, 1), extrato.Inicio);
        Assert.Equal(new DateOnly(2026, 11, 20), extrato.Fim);
        Assert.Equal(2, extrato.Transacoes.Count);
        Assert.Equal(new TransacaoOfx("2026111601", new DateOnly(2026, 11, 16), 288m, "CRED STONE PAGAMENTOS"), extrato.Transacoes[0]);
        Assert.Equal(new TransacaoOfx("2026111702", new DateOnly(2026, 11, 17), -1234.56m, "PAGTO ALUGUEL"), extrato.Transacoes[1]);
    }

    [Fact]
    public void Le_o_formato_xml_com_tags_de_fechamento()
    {
        const string xml = "<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20261105</DTPOSTED><TRNAMT>50.10</TRNAMT><FITID>X1</FITID><MEMO>PIX RECEBIDO</MEMO></STMTTRN></BANKTRANLIST></OFX>";

        var extrato = OfxLeitor.Ler(xml);

        var t = Assert.Single(extrato.Transacoes);
        Assert.Equal(("X1", new DateOnly(2026, 11, 5), 50.10m, "PIX RECEBIDO"), (t.Fitid, t.Data, t.Valor, t.Descricao));
        Assert.Null(extrato.Inicio);
    }

    [Fact]
    public void Decodifica_o_latin1_quando_o_cabecalho_diz_1252()
    {
        var bytes = Encoding.Latin1.GetBytes(Sgml.Replace("CRED STONE PAGAMENTOS", "CRÉDITO À VISTA").Replace("-1.234,56", "-10.00"));

        var extrato = OfxLeitor.Ler(bytes);

        Assert.Equal("CRÉDITO À VISTA", extrato.Transacoes[0].Descricao);
    }

    [Fact]
    public void Recusa_arquivo_sem_lancamentos_e_lancamento_incompleto()
    {
        Assert.Throws<FormatException>(() => OfxLeitor.Ler("<OFX><BANKTRANLIST></BANKTRANLIST></OFX>"));
        Assert.Throws<FormatException>(() => OfxLeitor.Ler("<OFX><STMTTRN><TRNAMT>10.00<FITID>1</STMTTRN></OFX>"));
        Assert.Throws<FormatException>(() => OfxLeitor.Ler("<OFX><STMTTRN><DTPOSTED>20261105<TRNAMT>abc<FITID>1</STMTTRN></OFX>"));
    }
}
