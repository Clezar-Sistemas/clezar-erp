using ClezarERP.Application.Comum.Cadastros;

namespace ClezarERP.Application.Impressao;

/// <summary>A lista já traz tudo: a pré-visualização troca de espelho sem voltar ao servidor.</summary>
public sealed record EspelhoDeImpressaoDto(Guid Id, string Nome, bool Ativo, uint Versao, string Tipo, bool Padrao, string Configuracao) : ICadastroComNomeDto;

public sealed record EspelhoDeImpressaoRequest(string Nome, uint? Versao, string Tipo, bool Padrao, string Configuracao) : ICadastroComNomeRequest;

public interface IEspelhoDeImpressaoService : ICadastroComNomeService<EspelhoDeImpressaoDto, EspelhoDeImpressaoDto, EspelhoDeImpressaoRequest>;
