using ClezarERP.Application.Listagem;
using ClezarERP.Domain.Entities;

namespace ClezarERP.Application.Clientes;

/// <summary>Linha das listagens e do seletor rápido.</summary>
public sealed record ClienteResumoDto(
    Guid Id,
    string Nome,
    TipoDePreco TipoDePreco,
    bool EhRevendedora,
    string? Documento,
    string? Telefone,
    string? Cidade,
    string? Uf,
    bool Ativo);

public sealed record ClienteDto(
    Guid Id,
    string Nome,
    TipoDePreco TipoDePreco,
    bool EhRevendedora,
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
public sealed record ClienteRequest(
    string Nome,
    TipoDePreco TipoDePreco,
    bool EhRevendedora,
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

public enum FalhaCliente
{
    NaoEncontrado,
    DocumentoEmUso,
}

public sealed record ResultadoCliente<T>(T? Valor, FalhaCliente? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoCliente
{
    public static ResultadoCliente<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoCliente<T> Erro<T>(FalhaCliente falha) => new(default, falha);
}

public interface IClienteService
{
    Task<PaginaDeResultado<ClienteResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoCliente<ClienteDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoCliente<ClienteDto>> CriarAsync(ClienteRequest dados, CancellationToken ct);

    Task<ResultadoCliente<ClienteDto>> AtualizarAsync(Guid id, ClienteRequest dados, CancellationToken ct);

    Task<ResultadoCliente<ClienteDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
