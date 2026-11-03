using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Estoque.Colecoes;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record ColecaoResumoDto(Guid Id, string Nome, bool Ativo);

public sealed record ColecaoDto(Guid Id, string Nome, bool Ativo, uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record ColecaoRequest(string Nome, uint? Versao) : ICadastroComNomeRequest;

public interface IColecaoService : ICadastroComNomeService<ColecaoDto, ColecaoResumoDto, ColecaoRequest>;
