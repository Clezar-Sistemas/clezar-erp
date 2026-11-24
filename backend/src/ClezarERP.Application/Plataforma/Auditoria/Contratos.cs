using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Plataforma.Auditoria;

/// <summary>Uma alteração gravada no log: quem, quando, em qual registro e o que mudou (JSON por campo).</summary>
public sealed record RegistroDeAuditoriaDto(Guid Id, DateTime Quando, Guid? UsuarioId, string Usuario, string Entidade, string EntidadeId, string Acao, string Alteracoes);

/// <summary>Filtros da consulta de auditoria; todos opcionais.</summary>
public sealed record FiltroDeAuditoria
{
    public string? Entidade { get; init; }

    public string? EntidadeId { get; init; }

    public Guid? UsuarioId { get; init; }

    /// <summary>Criado, Alterado ou Excluido.</summary>
    public string? Acao { get; init; }

    /// <summary>Dia inicial (inclusive), no horário de Brasília.</summary>
    public DateOnly? De { get; init; }

    /// <summary>Dia final (inclusive), no horário de Brasília.</summary>
    public DateOnly? Ate { get; init; }

    public int Pagina { get; init; } = 1;

    public int Tamanho { get; init; } = ParametrosDeListagem.TamanhoPadrao;
}

/// <summary>Consulta (só leitura) do log de alterações da empresa da sessão.</summary>
public interface IAuditoriaService
{
    Task<PaginaDeResultado<RegistroDeAuditoriaDto>> ListarAsync(FiltroDeAuditoria filtro, CancellationToken ct);

    /// <summary>Nomes das entidades que já têm registro, para o filtro da tela.</summary>
    Task<IReadOnlyList<string>> EntidadesAsync(CancellationToken ct);
}
