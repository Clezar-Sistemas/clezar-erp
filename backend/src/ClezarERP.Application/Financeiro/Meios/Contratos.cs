using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Domain.Entities.Financeiro;

namespace ClezarERP.Application.Financeiro.Meios;

/// <summary>Uma célula da tabela de taxas do meio de cartão. Débito tem 1 parcela.</summary>
public sealed record TaxaDeCartaoDto(BandeiraDeCartao Bandeira, int Parcelas, decimal TaxaPercentual);

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record MeioDePagamentoResumoDto(Guid Id, string Nome, MetodoDePagamento Tipo, string? ContaBancaria, bool AceitaParcelas, bool Ativo, QuemPagaATaxa QuemPagaATaxa, bool AguardaConciliacao);

public sealed record MeioDePagamentoDto(
    Guid Id,
    string Nome,
    MetodoDePagamento Tipo,
    bool AceitaParcelas,
    QuemPagaATaxa QuemPagaATaxa,
    bool AguardaConciliacao,
    Guid? ContaBancariaId,
    string? ContaBancaria,
    int PrazoEmDiasUteis,
    ModoDeRecebimento Modo,
    Guid? OperadoraId,
    string? Operadora,
    IReadOnlyList<TaxaDeCartaoDto> Taxas,
    bool Ativo,
    uint Versao) : ICadastroComNomeDto;

/// <summary>
/// Dados editáveis: o meio inteiro. As taxas que vêm substituem as que existiam. Só crédito e boleto aceitam parcelas, e só cartão
/// tem taxas (débito, só de 1 parcela). <c>Versao</c> é obrigatória na atualização e vale também quando só as taxas mudam.
/// </summary>
public sealed record MeioDePagamentoRequest(
    string Nome,
    MetodoDePagamento Tipo,
    bool AceitaParcelas,
    QuemPagaATaxa QuemPagaATaxa,
    bool AguardaConciliacao,
    Guid? ContaBancariaId,
    int PrazoEmDiasUteis,
    ModoDeRecebimento Modo,
    Guid? OperadoraId,
    IReadOnlyList<TaxaDeCartaoDto> Taxas,
    uint? Versao) : ICadastroComNomeRequest;

public interface IMeioDePagamentoService : ICadastroComNomeService<MeioDePagamentoDto, MeioDePagamentoResumoDto, MeioDePagamentoRequest>
{
    /// <summary>
    /// Cria os meios mais comuns que ainda não existem (Dinheiro, PIX, Cartão de débito e Cartão de crédito), com os padrões de cada
    /// tipo. Quem já tem um meio com o mesmo nome fica como está. Devolve só os criados.
    /// </summary>
    Task<IReadOnlyList<MeioDePagamentoResumoDto>> CriarMeiosComunsAsync(CancellationToken ct);
}
