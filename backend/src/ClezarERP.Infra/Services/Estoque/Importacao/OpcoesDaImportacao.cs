using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Infra.Data;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

public sealed class OpcoesDaImportacao(ClezarDbContext db, FontesDeCadastro fontes) : IOpcoesDaImportacao
{
    public async Task<OpcoesDaImportacaoDto> ObterAsync(CancellationToken ct)
    {
        var catalogo = await CatalogoDaImportacao.CarregarAsync(db, fontes, ct);
        var grade = catalogo.Cadastros["grade"];
        var grades = grade.Ativos.Select(nome => Grade(nome, catalogo.Grades[grade.Achar(nome)[0].Id].Nomes)).ToList();

        return new OpcoesDaImportacaoDto(
            [
                .. ColunasImportaveis.Fixas.Select(c => Descrever(c, porTamanho: false, catalogo)),
                .. ColunasImportaveis.PorTamanho.Select(c => Descrever(c, porTamanho: true, catalogo)),
            ],
            grades,
            ColunasImportaveis.Fixas
                .Where(c => c.Anotacao.Cadastro is not null)
                .ToDictionary(c => c.Nome, c => (IReadOnlyList<string>)[.. catalogo.Cadastros[c.Anotacao.Cadastro!].Ativos]),
            [.. grades.SelectMany(g => g.Tamanhos).Select(LeitorDaImportacao.Normalizar).Distinct()]);
    }

    private static GradeParaImportacaoDto Grade(string nome, IReadOnlyList<string> tamanhos) =>
        new(nome, tamanhos, [.. tamanhos.Select(LeitorDaImportacao.Normalizar)]);

    private static ColunaDaImportacaoDto Descrever(Coluna c, bool porTamanho, CatalogoDaImportacao catalogo)
    {
        var tipo = c.Tipo switch
        {
            TipoDeColuna.Inteiro => "inteiro",
            TipoDeColuna.Decimal => "decimal",
            TipoDeColuna.SimNao => "sim_nao",
            _ => "texto",
        };
        var a = c.Anotacao;
        return new ColunaDaImportacaoDto(c.Nome, a.Rotulo, a.Regra, tipo, a.Obrigatorio, porTamanho, a.Cadastro, c.Varios, a.Cadastro is { } chave && catalogo.Cadastros[chave].Criavel);
    }
}
