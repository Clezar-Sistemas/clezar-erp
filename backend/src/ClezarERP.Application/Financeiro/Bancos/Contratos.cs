using ClezarERP.Application.Comum.Listagem;

namespace ClezarERP.Application.Financeiro.Bancos;

/// <summary>Linha da listagem e do seletor de banco.</summary>
public sealed record BancoResumoDto(Guid Id, string Codigo, string Nome);

public sealed record BancoDto(Guid Id, string Codigo, string Ispb, string Nome);

/// <summary>
/// A lista de bancos do Brasil, guardada num JSON no servidor e igual para todas as empresas. Quem a renova é o job "bancos" da
/// Administração; sem ele ter rodado, vale a lista que vem embutida na aplicação.
/// </summary>
public interface IListaDeBancos
{
    IReadOnlyList<BancoDto> Todos();

    BancoDto? Obter(Guid id);

    /// <summary>Grava a nova lista no servidor e passa a usá-la. Mantém a anterior se a gravação falhar.</summary>
    Task SubstituirAsync(IReadOnlyList<BancoDto> bancos, string fonte, CancellationToken ct);
}

/// <summary>A lista de bancos do Brasil. Só leitura: a lista é a do Banco Central e igual para todas as empresas.</summary>
public interface IBancoService
{
    Task<PaginaDeResultado<BancoResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct);

    /// <summary>Nulo quando o banco não existe.</summary>
    Task<BancoDto?> ObterAsync(Guid id, CancellationToken ct);
}
