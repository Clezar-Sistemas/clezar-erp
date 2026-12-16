using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Pessoas;

/// <summary>Dados editáveis de uma pessoa. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public interface IPessoaRequest
{
    string Nome { get; }

    string? Documento { get; }

    string? Telefone { get; }

    string? Email { get; }

    string? Cep { get; }

    string? Logradouro { get; }

    string? Numero { get; }

    string? Complemento { get; }

    string? Bairro { get; }

    string? Cidade { get; }

    string? Uf { get; }

    double? Latitude { get; }

    double? Longitude { get; }

    string? Observacao { get; }

    uint? Versao { get; }
}

public interface IPessoaDto
{
    Guid Id { get; }
}

public enum FalhaPessoa
{
    NaoEncontrado,
    DocumentoEmUso,
    FotoInvalida,
}

public sealed record ResultadoPessoa<T>(T? Valor, FalhaPessoa? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoPessoa
{
    public static ResultadoPessoa<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoPessoa<T> Erro<T>(FalhaPessoa falha) => new(default, falha);
}

/// <summary>O que todo cadastro de pessoa oferece. Cada cadastro só nomeia seus DTOs (o contrato HTTP segue por cadastro).</summary>
public interface IPessoaService<TDto, TResumo, TRequest>
    where TDto : IPessoaDto
    where TRequest : IPessoaRequest
{
    Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoPessoa<TDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoPessoa<TDto>> CriarAsync(TRequest dados, CancellationToken ct);

    Task<ResultadoPessoa<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct);

    Task<ResultadoPessoa<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
