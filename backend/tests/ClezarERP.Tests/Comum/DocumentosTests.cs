using System.Text.Json;
using ClezarERP.Domain.Documentos;

namespace ClezarERP.Tests.Comum;

/// <summary>Os mesmos casos (docs/testes/documentos.json) rodam no desktop, para os dois lados concordarem.</summary>
public class DocumentosTests
{
    private static readonly JsonElement Casos = JsonDocument.Parse(File.ReadAllText(Caminho())).RootElement;

    private static string Caminho()
    {
        var pasta = new DirectoryInfo(AppContext.BaseDirectory);
        while (pasta is not null && !File.Exists(Path.Combine(pasta.FullName, "docs", "testes", "documentos.json")))
        {
            pasta = pasta.Parent;
        }

        return Path.Combine(pasta?.FullName ?? throw new InvalidOperationException("Raiz do repositório não encontrada."), "docs", "testes", "documentos.json");
    }

    public static TheoryData<string> Lista(string chave)
    {
        var dados = new TheoryData<string>();
        foreach (var item in Casos.GetProperty(chave).EnumerateArray())
        {
            dados.Add(item.GetString()!);
        }

        return dados;
    }

    public static TheoryData<string> CpfValidos() => Lista("cpfValidos");

    public static TheoryData<string> CpfInvalidos() => Lista("cpfInvalidos");

    public static TheoryData<string> CnpjValidos() => Lista("cnpjValidos");

    public static TheoryData<string> CnpjInvalidos() => Lista("cnpjInvalidos");

    public static TheoryData<string> CepValidos() => Lista("cepValidos");

    public static TheoryData<string> CepInvalidos() => Lista("cepInvalidos");

    public static TheoryData<string> TelefoneValidos() => Lista("telefoneValidos");

    public static TheoryData<string> TelefoneInvalidos() => Lista("telefoneInvalidos");

    [Theory]
    [MemberData(nameof(CpfValidos))]
    public void Cpf_valido(string texto) => Assert.True(Documentos.CpfValido(texto));

    [Theory]
    [MemberData(nameof(CpfInvalidos))]
    public void Cpf_invalido(string texto) => Assert.False(Documentos.CpfValido(texto));

    [Theory]
    [MemberData(nameof(CnpjValidos))]
    public void Cnpj_valido(string texto) => Assert.True(Documentos.CnpjValido(texto));

    [Theory]
    [MemberData(nameof(CnpjInvalidos))]
    public void Cnpj_invalido(string texto) => Assert.False(Documentos.CnpjValido(texto));

    [Theory]
    [MemberData(nameof(CepValidos))]
    public void Cep_valido(string texto) => Assert.True(Documentos.CepValido(texto));

    [Theory]
    [MemberData(nameof(CepInvalidos))]
    public void Cep_invalido(string texto) => Assert.False(Documentos.CepValido(texto));

    [Theory]
    [MemberData(nameof(TelefoneValidos))]
    public void Telefone_valido(string texto) => Assert.True(Documentos.TelefoneValido(texto));

    [Theory]
    [MemberData(nameof(TelefoneInvalidos))]
    public void Telefone_invalido(string texto) => Assert.False(Documentos.TelefoneValido(texto));

    [Fact]
    public void Formata_e_guarda_so_digitos()
    {
        var f = Casos.GetProperty("formatacao");
        foreach (var par in f.GetProperty("cpf").EnumerateObject()) { Assert.Equal(par.Value.GetString(), Documentos.FormatarCpf(par.Name)); }
        foreach (var par in f.GetProperty("cnpj").EnumerateObject()) { Assert.Equal(par.Value.GetString(), Documentos.FormatarCnpj(par.Name)); }
        foreach (var par in f.GetProperty("cep").EnumerateObject()) { Assert.Equal(par.Value.GetString(), Documentos.FormatarCep(par.Name)); }
        foreach (var par in f.GetProperty("telefone").EnumerateObject()) { Assert.Equal(par.Value.GetString(), Documentos.FormatarTelefone(par.Name)); }
        Assert.Equal("52998224725", Documentos.SoDigitos("529.982.247-25"));
        Assert.Equal("529.982.247-25", Documentos.FormatarDocumento("52998224725"));
        Assert.Equal("11.222.333/0001-81", Documentos.FormatarDocumento("11222333000181"));
        Assert.Equal("123", Documentos.FormatarDocumento("123"));
    }
}
