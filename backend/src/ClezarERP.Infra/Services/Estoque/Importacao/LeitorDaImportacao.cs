using System.Text;
using ClezarERP.Application.Estoque.Importacao;

namespace ClezarERP.Infra.Services.Estoque.Importacao;

/// <summary>Transforma o arquivo em linhas de produto: confere tamanho, formato e cabeçalho, sem julgar os valores.</summary>
public sealed class LeitorDaImportacao : ILeitorDaImportacao
{
    public const int MaximoDeLinhas = 2000;
    private const int MaximoDeBytes = 5 * 1024 * 1024;

    public ResultadoDeArquivo<PlanilhaLidaDto> Ler(LeituraDeImportacaoRequest dados)
    {
        ArgumentNullException.ThrowIfNull(dados);

        byte[] bytes;
        try
        {
            // Antes de decodificar: um texto gigante não deve alocar o arquivo inteiro só para ser recusado.
            if ((dados.DadosBase64?.Length ?? 0) > (MaximoDeBytes / 3 * 4) + 8)
            {
                return Recusada($"O arquivo passa de {MaximoDeBytes / (1024 * 1024)} MB.");
            }

            bytes = Convert.FromBase64String(dados.DadosBase64 ?? "");
        }
        catch (FormatException)
        {
            return Recusada("O arquivo não pôde ser lido.");
        }

        if (bytes.Length == 0)
        {
            return Recusada("O arquivo está vazio.");
        }

        if (bytes.Length > MaximoDeBytes)
        {
            return Recusada($"O arquivo passa de {MaximoDeBytes / (1024 * 1024)} MB.");
        }

        IReadOnlyList<LinhaDaPlanilha> linhas;
        try
        {
            linhas = LeitorDePlanilha.Ler(dados.NomeDoArquivo, bytes);
        }
        catch (PlanilhaInvalidaException ex)
        {
            return Recusada(ex.Message);
        }

        if (linhas.Count == 0)
        {
            return Recusada("A planilha está vazia.");
        }

        var colunas = linhas[0].Celulas.Select(Normalizar).ToList();
        if (CabecalhoInvalido(colunas) is { } problemaDoCabecalho)
        {
            return Recusada(problemaDoCabecalho);
        }

        if (linhas.Count == 1)
        {
            return Recusada("A planilha só tem o cabeçalho: não há nenhum produto.");
        }

        if (linhas.Count - 1 > MaximoDeLinhas)
        {
            return Recusada($"A planilha tem {linhas.Count - 1} linhas de produto; o limite é {MaximoDeLinhas}. Divida em mais de um arquivo.");
        }

        return new ResultadoDeArquivo<PlanilhaLidaDto>(new PlanilhaLidaDto([.. linhas.Skip(1).Select(l => Montar(l, colunas))]), null);
    }

    private static ResultadoDeArquivo<PlanilhaLidaDto> Recusada(string mensagem) => new(null, mensagem);

    private static LinhaDeImportacaoDto Montar(LinhaDaPlanilha linha, List<string> colunas)
    {
        var valores = new Dictionary<string, string>(StringComparer.Ordinal);
        for (var i = 0; i < colunas.Count; i++)
        {
            if (colunas[i].Length > 0)
            {
                valores[colunas[i]] = i < linha.Celulas.Count ? linha.Celulas[i] : "";
            }
        }

        return new LinhaDeImportacaoDto(linha.Numero, valores);
    }

    private const string Acentuadas = "áàâãäåçéèêëíìîïñóòôõöúùûüýÿ";
    private const string SemAcento = "aaaaaaceeeeiiiinooooouuuuyy";

    /// <summary>
    /// Nome da coluna sem acento, em minúsculas e com "_" no lugar de espaços e símbolos: "Preço Varejo" vira "preco_varejo". O acento sai por
    /// um mapa fixo, e não por <c>Normalize</c>: o container do servidor (Alpine) roda o .NET sem ICU, onde a normalização não decompõe nada.
    /// </summary>
    internal static string Normalizar(string texto)
    {
        var sem = new StringBuilder();
        foreach (var original in (texto ?? "").ToLowerInvariant())
        {
            var posicao = Acentuadas.IndexOf(original, StringComparison.Ordinal);
            var c = posicao >= 0 ? SemAcento[posicao] : original;
            sem.Append(char.IsAsciiLetterOrDigit(c) ? c : '_');
        }

        return string.Join('_', sem.ToString().Split('_', StringSplitOptions.RemoveEmptyEntries));
    }

    private static string? CabecalhoInvalido(List<string> colunas)
    {
        var faltam = ColunasImportaveis.Fixas.Where(c => c.Anotacao.Obrigatorio && !colunas.Contains(c.Nome)).Select(c => c.Nome).ToList();
        if (faltam.Count > 0)
        {
            return $"Faltam colunas no cabeçalho: {string.Join(", ", faltam)}.";
        }

        var repetidas = colunas.Where(c => c.Length > 0).GroupBy(c => c).Where(g => g.Count() > 1).Select(g => g.Key).ToList();
        if (repetidas.Count > 0)
        {
            return $"Há colunas repetidas no cabeçalho: {string.Join(", ", repetidas)}.";
        }

        var desconhecidas = colunas.Where(c => c.Length > 0 && !ColunasImportaveis.Fixas.Any(f => f.Nome == c) && ColunasImportaveis.DoTamanho(c) is null).ToList();
        return desconhecidas.Count > 0 ? $"Coluna desconhecida no cabeçalho: {string.Join(", ", desconhecidas)}." : null;
    }
}
