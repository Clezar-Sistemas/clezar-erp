using ClezarERP.Application.CargaInicial;
using ClezarERP.Application.Estoque.Importacao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Estoque.Importacao;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>Lê o arquivo, confere o cabeçalho e entrega as linhas a quem sabe importar o tipo, numa transação só.</summary>
public sealed class CargaInicialService(ClezarDbContext db, IEnumerable<ICargaDePlanilha> cargas) : ICargaInicialService
{
    private const int MaximoDeLinhas = 2000;
    private const int MaximoDeBytes = 5 * 1024 * 1024;

    public async Task<ResultadoDeCarga> ImportarAsync(CargaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (cargas.FirstOrDefault(c => c.Tipo == dados.Tipo) is not { } carga)
        {
            return Recusada("Tipo de planilha desconhecido.");
        }

        if (string.IsNullOrEmpty(dados.DadosBase64) || dados.DadosBase64.Length > (MaximoDeBytes / 3 * 4) + 8)
        {
            return Recusada("Envie um arquivo de até 5 MB.");
        }

        IReadOnlyList<LinhaDaPlanilha> planilha;
        try
        {
            planilha = LeitorDePlanilha.Ler(dados.NomeDoArquivo, Convert.FromBase64String(dados.DadosBase64));
        }
        catch (FormatException)
        {
            return Recusada("O arquivo não pôde ser lido.");
        }
        catch (PlanilhaInvalidaException ex)
        {
            return Recusada(ex.Message);
        }

        if (planilha.Count < 2)
        {
            return Recusada("A planilha não tem nenhuma linha além do cabeçalho.");
        }

        if (planilha.Count - 1 > MaximoDeLinhas)
        {
            return Recusada($"O limite é {MaximoDeLinhas} linhas por planilha. Divida em mais de um arquivo.");
        }

        var colunas = planilha[0].Celulas.Select(Normalizar).ToList();
        if (carga.Obrigatorias.Except(colunas).ToList() is { Count: > 0 } faltando)
        {
            return Recusada($"Faltam colunas: {string.Join(", ", faltando)}.");
        }

        // Coluna desconhecida costuma ser nome digitado errado: ignorar perderia o dado sem aviso.
        if (colunas.Where(c => c.Length > 0).Except(carga.Obrigatorias.Concat(carga.Opcionais)).ToList() is { Count: > 0 } sobrando)
        {
            return Recusada($"Colunas desconhecidas: {string.Join(", ", sobrando)}.");
        }

        var erros = new List<ErroDaImportacaoDto>();
        var linhas = planilha.Skip(1).Select(l => new LinhaDeCarga(l.Numero, Celulas(colunas, l), erros)).ToList();

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        var importados = await carga.ImportarAsync(linhas, ct);
        var aplicar = erros.Count == 0 && !dados.ApenasValidar;
        if (aplicar)
        {
            await transacao.CommitAsync(ct);
        }
        else
        {
            await transacao.RollbackAsync(ct);
        }

        db.ChangeTracker.Clear();
        return new ResultadoDeCarga(new ResultadoDaCargaDto(linhas.Count, importados, aplicar, [.. erros.OrderBy(e => e.Linha)]), null);
    }

    private static Dictionary<string, string> Celulas(List<string> colunas, LinhaDaPlanilha linha)
    {
        var celulas = new Dictionary<string, string>(StringComparer.Ordinal);
        for (var i = 0; i < colunas.Count && i < linha.Celulas.Count; i++)
        {
            celulas[colunas[i]] = linha.Celulas[i];
        }

        return celulas;
    }

    private const string Acentuadas = "áàâãéêíóôõúüç";
    private const string SemAcento = "aaaaeeiooouuc";

    /// <summary>"Descrição" e "descricao" são a mesma coluna. A troca é à mão: a API roda sem dados de cultura, e a normalização não tira acento.</summary>
    private static string Normalizar(string titulo) =>
        new([.. titulo.Trim().ToLowerInvariant().Select(c => Acentuadas.IndexOf(c, StringComparison.Ordinal) is var i and >= 0 ? SemAcento[i] : c == ' ' ? '_' : c)]);

    private static ResultadoDeCarga Recusada(string mensagem) => new(null, mensagem);
}
