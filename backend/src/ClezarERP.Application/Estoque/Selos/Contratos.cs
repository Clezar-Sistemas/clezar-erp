using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Estoque.Imagens;

namespace ClezarERP.Application.Estoque.Selos;

/// <summary>Linha das listagens e do seletor do produto.</summary>
public sealed record SeloResumoDto(Guid Id, string Nome, bool Ativo, string? ImagemUrl);

public sealed record SeloDto(Guid Id, string Nome, bool Ativo, uint Versao, string? ImagemUrl) : ICadastroComNomeDto;

/// <summary>Dados editáveis. A imagem vai à parte. <c>Versao</c> é obrigatória na atualização.</summary>
public sealed record SeloRequest(string Nome, uint? Versao) : ICadastroComNomeRequest;

public interface ISeloService : ICadastroComNomeService<SeloDto, SeloResumoDto, SeloRequest>;

public enum FalhaDaImagemDoSelo
{
    NaoEncontrado,
    ImagemInvalida,
}

public sealed record ResultadoDaImagemDoSelo(SeloDto? Valor, FalhaDaImagemDoSelo? Falha);

public interface IImagemDoSeloService
{
    /// <summary>Põe ou troca a imagem (JPEG, PNG ou WebP, até 512 KB).</summary>
    Task<ResultadoDaImagemDoSelo> SalvarAsync(Guid seloId, ImagemRequest dados, CancellationToken ct);

    Task<ResultadoDaImagemDoSelo> RemoverAsync(Guid seloId, CancellationToken ct);
}
