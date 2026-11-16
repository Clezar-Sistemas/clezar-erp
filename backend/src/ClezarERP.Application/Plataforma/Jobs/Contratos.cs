namespace ClezarERP.Application.Plataforma.Jobs;

/// <summary>
/// Uma tarefa que só o administrador dispara (por exemplo, consultar a lista de bancos e guardá-la num JSON no servidor).
/// Job novo = uma classe que implementa isto e um registro na composição; a tela de Jobs o lista sozinha.
/// </summary>
public interface IJobDeAdministracao
{
    /// <summary>Identificador estável ("bancos").</summary>
    string Chave { get; }

    string Nome { get; }

    string Descricao { get; }

    /// <summary>Faz o trabalho e devolve o que foi feito ("460 bancos atualizados"). Falha = exceção; a mensagem vai para o histórico.</summary>
    Task<string> ExecutarAsync(CancellationToken ct);
}

public sealed record ExecucaoDeJobDto(Guid Id, string Chave, DateTime IniciadoEm, DateTime? ConcluidoEm, bool Sucesso, string Mensagem, string DisparadoPor);

public sealed record JobDto(string Chave, string Nome, string Descricao, ExecucaoDeJobDto? UltimaExecucao);

public enum FalhaJob
{
    NaoEncontrado,

    /// <summary>O mesmo job já está rodando.</summary>
    EmExecucao,
}

public sealed record ResultadoJob(ExecucaoDeJobDto? Valor, FalhaJob? Falha)
{
    public bool Sucesso => Falha is null;
}

public interface IJobsAdminService
{
    Task<IReadOnlyList<JobDto>> ListarAsync(CancellationToken ct);

    /// <summary>Roda o job e devolve a execução (que pode ter terminado em falha: <c>Sucesso = false</c>).</summary>
    Task<ResultadoJob> ExecutarAsync(string chave, Guid? usuarioId, CancellationToken ct);

    /// <summary>As últimas execuções, da mais nova para a mais antiga.</summary>
    Task<IReadOnlyList<ExecucaoDeJobDto>> HistoricoAsync(string? chave, CancellationToken ct);
}
