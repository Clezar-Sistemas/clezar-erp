using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Financeiro.Titulos;

namespace ClezarERP.Application.Financeiro.ContasRecorrentes;

/// <summary>Linha das listagens.</summary>
public sealed record ContaRecorrenteResumoDto(Guid Id, string Nome, decimal Valor, int DiaDoVencimento, string? Fornecedor, string Categoria, DateOnly Inicio, DateOnly? Fim, DateOnly? UltimaCompetencia, bool Ativo);

public sealed record ContaRecorrenteDto(
    Guid Id,
    string Nome,
    decimal Valor,
    int DiaDoVencimento,
    Guid? FornecedorId,
    string? Fornecedor,
    Guid CategoriaFinanceiraId,
    string Categoria,
    DateOnly Inicio,
    DateOnly? Fim,
    DateOnly? UltimaCompetencia,
    string? Observacao,
    bool Ativo,
    uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. <c>Inicio</c> e <c>Fim</c> são meses (vale o ano e o mês); o dia do vencimento vai de 1 a 31.</summary>
public sealed record ContaRecorrenteRequest(
    string Nome,
    decimal Valor,
    int DiaDoVencimento,
    Guid? FornecedorId,
    Guid CategoriaFinanceiraId,
    DateOnly Inicio,
    DateOnly? Fim,
    string? Observacao,
    uint? Versao) : ICadastroComNomeRequest;

/// <summary>O que a geração fez: quantos títulos criou, de quantas contas recorrentes, até que mês, e quantas não deu para gerar (categoria ou fornecedor desativado).</summary>
public sealed record GeracaoDeRecorrentesDto(int TitulosGerados, int ContasRecorrentes, DateOnly AteCompetencia, int ComFalha);

public interface IContaRecorrenteService : ICadastroComNomeService<ContaRecorrenteDto, ContaRecorrenteResumoDto, ContaRecorrenteRequest>
{
    /// <summary>
    /// Gera as contas a pagar dos meses que ainda não saíram, até o mês <paramref name="ate"/> (padrão: o mês de hoje), das contas
    /// recorrentes ativas. Rodar de novo não duplica: cada mês sai uma vez.
    /// </summary>
    Task<ResultadoDeTitulo<GeracaoDeRecorrentesDto>> GerarAsync(DateOnly? ate, CancellationToken ct);
}
