using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Estoque.Composicoes;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record ComposicaoResumoDto(Guid Id, string Nome, bool Ativo);

public sealed record ComposicaoDto(Guid Id, string Nome, bool Ativo, uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record ComposicaoRequest(string Nome, uint? Versao) : ICadastroComNomeRequest;

public interface IComposicaoService : ICadastroComNomeService<ComposicaoDto, ComposicaoResumoDto, ComposicaoRequest>;
