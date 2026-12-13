namespace ClezarERP.Application.Estoque.Importacao;

/// <summary>A planilha (CSV ou XLSX) em base64, para ser só lida: o que ela traz volta em linhas, sem validar valores nem gravar.</summary>
public sealed record LeituraDeImportacaoRequest(string NomeDoArquivo, string DadosBase64);

/// <summary>
/// Uma linha de produto como está na planilha (ou como a pessoa a corrigiu na tela): o texto de cada coluna do cabeçalho ("nome",
/// "estoque_p"). <c>Linha</c> é o número dela na planilha.
/// </summary>
public sealed record LinhaDeImportacaoDto(int Linha, IReadOnlyDictionary<string, string>? Valores);

public sealed record PlanilhaLidaDto(IReadOnlyList<LinhaDeImportacaoDto> Linhas);

/// <summary>
/// As linhas a importar. Com <c>ApenasValidar</c>, confere tudo e não grava nada; sem ele, grava se (e só se) todas as linhas valem.
/// Sem <c>CriarCadastros</c>, marca, categoria, coleção ou composição que não existe é erro na linha.
/// </summary>
public sealed record ImportacaoDeProdutosRequest(IReadOnlyList<LinhaDeImportacaoDto> Linhas, bool ApenasValidar, bool CriarCadastros);

/// <summary>Um problema da planilha. <c>Linha</c> zero é um problema do conjunto. <c>Sugestao</c> é um valor existente parecido com o digitado.</summary>
public sealed record ErroDaImportacaoDto(int Linha, string? Coluna, string Mensagem, string? Sugestao = null);

/// <summary>Quantos registros a importação criou num cadastro (a coluna diz qual).</summary>
public sealed record CriadosNaImportacaoDto(string Coluna, int Quantidade);

/// <summary>
/// Um cadastro citado nas linhas que ainda não existe. <c>Coluna</c> diz qual (marca, selos...), <c>Produtos</c> quantas
/// linhas o citam e <c>Parecido</c> o nome já cadastrado que pode ser o mesmo.
/// </summary>
public sealed record CadastroNovoDto(string Coluna, string Nome, int Produtos, string? Parecido);

/// <summary>
/// <c>Importados</c> são os produtos que valem (os gravados, se <c>Aplicada</c>; os que seriam, se só se validou).
/// <c>Avisos</c> não impedem a importação.
/// </summary>
public sealed record ResultadoDaImportacaoDto(
    int Linhas,
    int Importados,
    bool Aplicada,
    IReadOnlyList<CriadosNaImportacaoDto> Criados,
    IReadOnlyList<ErroDaImportacaoDto> Erros,
    IReadOnlyList<ErroDaImportacaoDto> Avisos,
    IReadOnlyList<CadastroNovoDto> Novos,
    IReadOnlyList<ProdutoCriadoDto> Produtos);

/// <summary>O produto gravado a partir de uma linha: quem chamou usa o id para mandar as fotos.</summary>
public sealed record ProdutoCriadoDto(int Linha, Guid Id);

/// <summary><c>Chaves</c> são os tamanhos como aparecem no nome das colunas ("Único" vira "unico"), na mesma ordem.</summary>
public sealed record GradeParaImportacaoDto(string Nome, IReadOnlyList<string> Tamanhos, IReadOnlyList<string> Chaves);

/// <summary>
/// Uma coluna que a planilha aceita. <c>Tipo</c> é "texto", "inteiro", "decimal" ou "sim_nao". Com <c>PorTamanho</c>, o cabeçalho é o nome
/// seguido do tamanho ("estoque_p"). <c>Varios</c> aceita mais de um nome, separados por ponto e vírgula.
/// </summary>
public sealed record ColunaDaImportacaoDto(
    string Nome, string Rotulo, string Regra, string Tipo, bool Obrigatoria, bool PorTamanho, string? Cadastro, bool Varios, bool Criavel);

/// <summary>
/// O que a planilha aceita e o que ela pode citar, para o modelo, o tutorial e a revisão: as colunas, os nomes ativos de cada cadastro (pela
/// coluna) e os tamanhos das grades na forma do cabeçalho.
/// </summary>
public sealed record OpcoesDaImportacaoDto(
    IReadOnlyList<ColunaDaImportacaoDto> Colunas,
    IReadOnlyList<GradeParaImportacaoDto> Grades,
    IReadOnlyDictionary<string, IReadOnlyList<string>> Cadastros,
    IReadOnlyList<string> Tamanhos);

/// <summary>O pedido nem pôde ser processado (formato, tamanho, cabeçalho): <c>Mensagem</c> diz por quê.</summary>
public sealed record ResultadoDeArquivo<T>(T? Valor, string? Mensagem)
    where T : class
{
    public bool Sucesso => Valor is not null;
}

public interface ILeitorDaImportacao
{
    /// <summary>As colunas são os campos anotados do pedido de produto (ver <c>ImportavelAttribute</c>). Até 2.000 linhas.</summary>
    ResultadoDeArquivo<PlanilhaLidaDto> Ler(LeituraDeImportacaoRequest dados);
}

public interface IOpcoesDaImportacao
{
    Task<OpcoesDaImportacaoDto> ObterAsync(CancellationToken ct);
}

public interface IImportadorDeProdutos
{
    /// <summary>Só cria produtos novos (referência que já existe é erro); a grade tem de existir. Tudo ou nada: com qualquer erro, nada é gravado.</summary>
    Task<ResultadoDeArquivo<ResultadoDaImportacaoDto>> ImportarAsync(ImportacaoDeProdutosRequest dados, CancellationToken ct);
}
