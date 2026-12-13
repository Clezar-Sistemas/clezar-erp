using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Domain.Textos;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>O que a pessoa deve olhar antes de gravar e que não é erro: cadastros que vão nascer e valores estranhos.</summary>
internal static class ConferidorDaImportacao
{
    public static List<CadastroNovoDto> Novos(IReadOnlyList<LinhaDeImportacaoDto> linhas, CatalogoDaImportacao catalogo) =>
    [
        .. ColunasImportaveis.Fixas
            .Where(c => c.Anotacao.Cadastro is { } chave && catalogo.Cadastros[chave].Criavel)
            .SelectMany(coluna =>
            {
                var cadastro = catalogo.Cadastros[coluna.Anotacao.Cadastro!];
                return linhas
                    .SelectMany(l => ValoresDaPlanilha.Nomes(ValoresDaPlanilha.Texto(l, coluna.Nome), coluna.Varios))
                    .Where(nome => cadastro.Achar(nome).Count == 0)
                    .Select(cadastro.Canonico)
                    .GroupBy(nome => nome, StringComparer.OrdinalIgnoreCase)
                    .Select(g => new CadastroNovoDto(coluna.Nome, g.Key, g.Count(), cadastro.Parecido(g.Key)));
            }),
    ];

    public static List<ErroDaImportacaoDto> Avisos(IReadOnlyList<LinhaDeImportacaoDto> linhas, CatalogoDaImportacao catalogo)
    {
        var avisos = new List<ErroDaImportacaoDto>();
        var repetidos = linhas
            .Select(l => TextoParaComparar.Normalizar(ValoresDaPlanilha.Texto(l, "nome")))
            .Where(n => n.Length > 0)
            .GroupBy(n => n)
            .Where(g => g.Count() > 1)
            .Select(g => g.Key)
            .ToHashSet(StringComparer.Ordinal);

        foreach (var linha in linhas)
        {
            void Aviso(string coluna, string mensagem) => avisos.Add(new ErroDaImportacaoDto(linha.Linha, coluna, mensagem));

            var nome = TextoParaComparar.Normalizar(ValoresDaPlanilha.Texto(linha, "nome"));
            if (catalogo.NomesDeProdutos.Contains(nome))
            {
                Aviso("nome", "Já existe um produto com este nome.");
            }
            else if (repetidos.Contains(nome))
            {
                Aviso("nome", "O mesmo nome aparece em mais de uma linha.");
            }

            var varejo = ValoresDaPlanilha.Dinheiro(ValoresDaPlanilha.Texto(linha, "preco_varejo"));
            var atacado = ValoresDaPlanilha.Dinheiro(ValoresDaPlanilha.Texto(linha, "preco_atacado"));
            var custo = ValoresDaPlanilha.Dinheiro(ValoresDaPlanilha.Texto(linha, "custo"));
            if (atacado > varejo)
            {
                Aviso("preco_atacado", "O preço de atacado é maior que o de varejo.");
            }

            if (custo > (atacado ?? varejo))
            {
                Aviso("custo", "O custo é maior que o preço de venda.");
            }
        }

        return avisos;
    }
}
