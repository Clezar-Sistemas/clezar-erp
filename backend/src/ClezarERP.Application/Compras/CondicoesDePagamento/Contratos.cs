using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Compras.CondicoesDePagamento;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record CondicaoDePagamentoResumoDto(Guid Id, string Nome, int NumeroDeParcelas, int PrimeiroVencimentoEmDias, int IntervaloEmDias, bool Ativo);

public sealed record CondicaoDePagamentoDto(
    Guid Id,
    string Nome,
    int NumeroDeParcelas,
    int PrimeiroVencimentoEmDias,
    int IntervaloEmDias,
    bool Ativo,
    uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. À vista é 1 parcela em 0 dia; "30/60/90" é 3 parcelas, primeiro vencimento em 30 e intervalo de 30.</summary>
public sealed record CondicaoDePagamentoRequest(string Nome, int NumeroDeParcelas, int PrimeiroVencimentoEmDias, int IntervaloEmDias, uint? Versao) : ICadastroComNomeRequest;

public interface ICondicaoDePagamentoService : ICadastroComNomeService<CondicaoDePagamentoDto, CondicaoDePagamentoResumoDto, CondicaoDePagamentoRequest>;
