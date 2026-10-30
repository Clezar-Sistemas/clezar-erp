using ClezarERP.Application.Listagem;
using ClezarERP.Domain.Entities;

namespace ClezarERP.Application.Revendedores;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record RevendedorResumoDto(
    Guid Id,
    string Nome,
    string? Documento,
    string? Telefone,
    string? Cidade,
    string? Uf,
    bool Ativo);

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
    uint Versao);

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
    uint? Versao);

public enum FalhaRevendedor
{
    NaoEncontrado,
    DocumentoEmUso,
}

public sealed record ResultadoRevendedor<T>(T? Valor, FalhaRevendedor? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoRevendedor
{
    public static ResultadoRevendedor<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoRevendedor<T> Erro<T>(FalhaRevendedor falha) => new(default, falha);
}

public interface IRevendedorService
{
    Task<PaginaDeResultado<RevendedorResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoRevendedor<RevendedorDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoRevendedor<RevendedorDto>> CriarAsync(RevendedorRequest dados, CancellationToken ct);

    Task<ResultadoRevendedor<RevendedorDto>> AtualizarAsync(Guid id, RevendedorRequest dados, CancellationToken ct);

    Task<ResultadoRevendedor<RevendedorDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
