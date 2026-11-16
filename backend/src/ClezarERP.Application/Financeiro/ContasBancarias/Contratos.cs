using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.ContasBancarias;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record ContaBancariaResumoDto(Guid Id, string Nome, TipoDeConta Tipo, string? Banco, string? Agencia, string? Numero, bool Ativo);

public sealed record ContaBancariaDto(
    Guid Id,
    string Nome,
    TipoDeConta Tipo,
    Guid? BancoId,
    string? Banco,
    string? Agencia,
    string? Numero,
    decimal SaldoInicial,
    bool Ativo,
    uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. Caixa não tem banco, agência nem número; conta corrente exige o banco.</summary>
public sealed record ContaBancariaRequest(
    string Nome,
    TipoDeConta Tipo,
    Guid? BancoId,
    string? Agencia,
    string? Numero,
    decimal SaldoInicial,
    uint? Versao) : ICadastroComNomeRequest;

public interface IContaBancariaService : ICadastroComNomeService<ContaBancariaDto, ContaBancariaResumoDto, ContaBancariaRequest>;
