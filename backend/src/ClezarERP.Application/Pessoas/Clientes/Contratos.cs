
namespace ClezarERP.Application.Pessoas.Clientes;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record ClienteResumoDto(
    Guid Id,
    string Nome,
    string? Documento,
    string? Telefone,
    string? Cidade,
    string? Uf,
    bool Ativo,
    string? FotoUrl = null);

public sealed record ClienteDto(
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
    string? FotoUrl = null) : IPessoaDto;

/// <summary>
/// Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente). <c>Foto</c>: base64 (JPEG,
/// PNG ou WebP) para trocar, vazia para remover, nula para manter a que está.
/// </summary>
public sealed record ClienteRequest(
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
    string? Foto = null) : IPessoaRequest;

public interface IClienteService : IPessoaService<ClienteDto, ClienteResumoDto, ClienteRequest>;
