using ClezarERP.Application.Listagem;
using ClezarERP.Domain.Entities;

namespace ClezarERP.Application.Fornecedores;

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
    uint Versao);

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
    uint? Versao);

public enum FalhaFornecedor
{
    NaoEncontrado,
    DocumentoEmUso,
}

public sealed record ResultadoFornecedor<T>(T? Valor, FalhaFornecedor? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoFornecedor
{
    public static ResultadoFornecedor<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoFornecedor<T> Erro<T>(FalhaFornecedor falha) => new(default, falha);
}

public interface IFornecedorService
{
    Task<PaginaDeResultado<FornecedorResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoFornecedor<FornecedorDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoFornecedor<FornecedorDto>> CriarAsync(FornecedorRequest dados, CancellationToken ct);

    Task<ResultadoFornecedor<FornecedorDto>> AtualizarAsync(Guid id, FornecedorRequest dados, CancellationToken ct);

    Task<ResultadoFornecedor<FornecedorDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
