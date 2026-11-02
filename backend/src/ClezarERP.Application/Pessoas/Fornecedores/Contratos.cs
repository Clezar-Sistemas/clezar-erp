
namespace ClezarERP.Application.Pessoas.Fornecedores;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record FornecedorResumoDto(
    Guid Id,
    string Nome,
    string? Documento,
    string? Telefone,
    string? Cidade,
    string? Uf,
    bool Ativo);

public sealed record FornecedorDto(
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
    uint Versao) : IPessoaDto;

/// <summary>Dados editáveis. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public sealed record FornecedorRequest(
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
    uint? Versao) : IPessoaRequest;

public interface IFornecedorService : IPessoaService<FornecedorDto, FornecedorResumoDto, FornecedorRequest>;
