
namespace ClezarERP.Application.Pessoas.Revendedores;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record RevendedorResumoDto(
    Guid Id,
    string Nome,
    string? Documento,
    string? Telefone,
    string? Cidade,
    string? Uf,
    bool Ativo,
    decimal? ComissaoPadrao);

public sealed record RevendedorDto(
    Guid Id,
    string Nome,
    string? Documento,
    string? Telefone,
    string? Email,
    string? Cep,
    string? Logradouro,
    string? Numero,
    string? Complemento,
    string? Bairro,
    string? Cidade,
    string? Uf,
    double? Latitude,
    double? Longitude,
    string? Observacao,
    bool Ativo,
    uint Versao,
    decimal? ComissaoPadrao) : IPessoaDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record RevendedorRequest(
    string Nome,
    string? Documento,
    string? Telefone,
    string? Email,
    string? Cep,
    string? Logradouro,
    string? Numero,
    string? Complemento,
    string? Bairro,
    string? Cidade,
    string? Uf,
    double? Latitude,
    double? Longitude,
    string? Observacao,
    uint? Versao,
    decimal? ComissaoPadrao = null) : IPessoaRequest;

public interface IRevendedorService : IPessoaService<RevendedorDto, RevendedorResumoDto, RevendedorRequest>;
