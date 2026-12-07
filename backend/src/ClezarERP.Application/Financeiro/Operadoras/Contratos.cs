using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Financeiro.Operadoras;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record OperadoraResumoDto(Guid Id, string Nome, bool Ativo);

public sealed record OperadoraDto(Guid Id, string Nome, bool Ativo, uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record OperadoraRequest(string Nome, uint? Versao) : ICadastroComNomeRequest;

public interface IOperadoraService : ICadastroComNomeService<OperadoraDto, OperadoraResumoDto, OperadoraRequest>;
