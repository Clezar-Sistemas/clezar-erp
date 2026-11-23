namespace ClezarERP.Application.Estoque.Importacao;

/// <summary>
/// Importa produtos de uma planilha (CSV ou XLSX) em base64. Com <c>ApenasValidar</c>, confere tudo e não grava nada; sem ele, grava
/// se (e só se) todas as linhas valem.
/// </summary>
public sealed record ImportacaoDeProdutosRequest(string NomeDoArquivo, string DadosBase64, bool ApenasValidar);

/// <summary>Um problema da planilha. <c>Linha</c> é a linha na planilha (a do cabeçalho é a 1); zero é um problema do arquivo todo.</summary>
public sealed record ErroDaImportacaoDto(int Linha, string? Coluna, string Mensagem);

/// <summary>O que a importação criou além dos produtos: marcas, categorias, coleções e composições que a planilha cita e ainda não existiam.</summary>
public sealed record CriadosNaImportacaoDto(int Marcas, int Categorias, int Colecoes, int Composicoes);

/// <summary><c>Importados</c> são os produtos que valem (os que foram gravados, se <c>Aplicada</c>; os que seriam, se só se validou).</summary>
public sealed record ResultadoDaImportacaoDto(int Linhas, int Importados, bool Aplicada, CriadosNaImportacaoDto Criados, IReadOnlyList<ErroDaImportacaoDto> Erros);

/// <summary>O arquivo não pôde nem ser lido (formato, tamanho, cabeçalho): <c>Mensagem</c> diz por quê. Erros de linha vão no resultado.</summary>
public sealed record ResultadoDeImportacao(ResultadoDaImportacaoDto? Valor, string? Mensagem)
{
    public bool Sucesso => Valor is not null;
}

public interface IImportadorDeProdutos
{
    /// <summary>
    /// Colunas: referencia (vazia gera a automática), nome, marca, grade, preco_varejo, preco_atacado (obrigatórias), categoria, colecao,
    /// composicao, fechado (sim ou não), custo e uma estoque_&lt;tamanho&gt; por tamanho da grade. Até 2.000 linhas; só cria produtos novos
    /// (referência que já existe é erro); marca, categoria, coleção e composição que não existem são criadas; a grade tem de existir.
    /// Tudo ou nada: com qualquer erro, nada é gravado.
    /// </summary>
    Task<ResultadoDeImportacao> ImportarAsync(ImportacaoDeProdutosRequest dados, CancellationToken ct);
}
