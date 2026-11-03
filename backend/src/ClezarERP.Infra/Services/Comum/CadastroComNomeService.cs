using System.Linq.Expressions;
using ClezarERP.Application.Comum.Cadastros;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Comum;

/// <summary>
/// Regras de todo cadastro com nome: listar, obter, criar, atualizar e ativar/desativar, com nome único por empresa (sem
/// diferenciar maiúsculas de minúsculas) e controle de edição concorrente. Cada cadastro só diz como mostrar o registro
/// (<see cref="Resumir"/> e <see cref="Mapear"/>); o resto é igual para todos.
/// </summary>
public abstract class CadastroComNomeService<TEntidade, TDto, TResumo, TRequest>(ClezarDbContext db) : ICadastroComNomeService<TDto, TResumo, TRequest>
    where TEntidade : CadastroComNome, new()
    where TDto : ICadastroComNomeDto
    where TRequest : ICadastroComNomeRequest
{
    private static readonly MapaDeListagem<TEntidade> Mapa = new MapaDeListagem<TEntidade>(c => c.Id)
        .Busca(c => c.Nome)
        // Sem ordem pedida: o mais recente primeiro, valendo a data de alteração (que nasce igual à de cadastro).
        .Ordenavel("atualizadoEm", c => c.AtualizadoEm, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("nome", c => c.Nome)
        .Ordenavel("ativo", c => c.Ativo)
        .Ordenavel("criadoEm", c => c.CriadoEm)
        .FiltroTexto("nome", c => c.Nome)
        .FiltroIgual("ativo", c => c.Ativo, Booleano);

    /// <summary>Colunas da linha da listagem, traduzidas para SQL.</summary>
    protected abstract Expression<Func<TEntidade, TResumo>> Resumir { get; }

    /// <summary>Todos os dados do registro, para a consulta e a edição.</summary>
    protected abstract TDto Mapear(TEntidade registro);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Set<TEntidade>().AsNoTracking().ListarAsync(Mapa, parametros, Resumir, ct);

    public async Task<ResultadoDeCadastro<TDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var registro = await db.Set<TEntidade>().AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return registro is null ? ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NaoEncontrado) : ResultadoDeCadastro.Ok(Mapear(registro));
    }

    public async Task<ResultadoDeCadastro<TDto>> CriarAsync(TRequest dados, CancellationToken ct)
    {
        var registro = new TEntidade { Nome = dados.Nome.Trim() };

        if (await NomeEmUsoAsync(registro.Nome, null, ct))
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NomeEmUso);
        }

        db.Set<TEntidade>().Add(registro);
        return await SalvarAsync(registro, ct);
    }

    public async Task<ResultadoDeCadastro<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct)
    {
        var registro = await db.Set<TEntidade>().SingleOrDefaultAsync(c => c.Id == id, ct);
        if (registro is null)
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NaoEncontrado);
        }

        registro.Nome = dados.Nome.Trim();

        if (await NomeEmUsoAsync(registro.Nome, id, ct))
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NomeEmUso);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(registro).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(registro, ct);
    }

    public async Task<ResultadoDeCadastro<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var registro = await db.Set<TEntidade>().SingleOrDefaultAsync(c => c.Id == id, ct);
        if (registro is null)
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NaoEncontrado);
        }

        registro.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoDeCadastro.Ok(Mapear(registro));
    }

    private async Task<ResultadoDeCadastro<TDto>> SalvarAsync(TEntidade registro, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo nome: o índice único decide.
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NomeEmUso);
        }

        return ResultadoDeCadastro.Ok(Mapear(registro));
    }

    private Task<bool> NomeEmUsoAsync(string nome, Guid? ignorarId, CancellationToken ct)
    {
        var minusculo = nome.ToLowerInvariant();

        // Tem de virar lower(nome) no SQL, igual ao índice único da migration; string.Equals não garante essa tradução.
#pragma warning disable CA1862
        return db.Set<TEntidade>().AnyAsync(c => c.Nome.ToLower() == minusculo && c.Id != ignorarId, ct);
#pragma warning restore CA1862
    }
}
