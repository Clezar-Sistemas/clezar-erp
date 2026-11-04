using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Estoque.Marcas;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record MarcaResumoDto(Guid Id, string Nome, bool Ativo);

public sealed record MarcaDto(Guid Id, string Nome, bool Ativo, uint Versao) : ICadastroComNomeDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record MarcaRequest(string Nome, uint? Versao) : ICadastroComNomeRequest;

public interface IMarcaService : ICadastroComNomeService<MarcaDto, MarcaResumoDto, MarcaRequest>;
