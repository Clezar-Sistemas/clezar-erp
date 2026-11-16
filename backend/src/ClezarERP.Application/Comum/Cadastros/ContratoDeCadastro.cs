using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Comum.Cadastros;

/// <summary>Dados editáveis de um cadastro com nome. <c>Versao</c> é obrigatória na atualização (controle de edição concorrente).</summary>
public interface ICadastroComNomeRequest
{
    string Nome { get; }

    uint? Versao { get; }
}

public interface ICadastroComNomeDto
{
    Guid Id { get; }
}

public enum FalhaDeCadastro
{
    NaoEncontrado,
    NomeEmUso,

    /// <summary>O pedido aponta para um registro que não existe (ou é de outra empresa), como um banco inexistente.</summary>
    ReferenciaInvalida,
}

public sealed record ResultadoDeCadastro<T>(T? Valor, FalhaDeCadastro? Falha)
{
    public bool Sucesso => Falha is null;
}

public static class ResultadoDeCadastro
{
    public static ResultadoDeCadastro<T> Ok<T>(T valor) => new(valor, null);

    public static ResultadoDeCadastro<T> Erro<T>(FalhaDeCadastro falha) => new(default, falha);
}

/// <summary>O que todo cadastro com nome oferece. Cada cadastro só nomeia seus DTOs (o contrato HTTP segue por cadastro).</summary>
public interface ICadastroComNomeService<TDto, TResumo, TRequest>
    where TDto : ICadastroComNomeDto
    where TRequest : ICadastroComNomeRequest
{
    Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    Task<ResultadoDeCadastro<TDto>> ObterAsync(Guid id, CancellationToken ct);

    Task<ResultadoDeCadastro<TDto>> CriarAsync(TRequest dados, CancellationToken ct);

    Task<ResultadoDeCadastro<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct);

    Task<ResultadoDeCadastro<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct);
}
