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
    private static readonly MapaDeListagem<TEntidade> MapaPadrao = CriarMapaBase();

    /// <summary>
    /// Busca, ordenações e filtros que todo cadastro com nome tem. Quem precisa de filtro ou coluna própria parte deste mapa e
    /// o entrega em <see cref="Mapa"/>.
    /// </summary>
    protected static MapaDeListagem<TEntidade> CriarMapaBase() => new MapaDeListagem<TEntidade>(c => c.Id)
        .Busca(c => c.Nome)
        // Sem ordem pedida: em ordem alfabética (a data de alteração é só para quem pedir).
        .Ordenavel("nome", c => c.Nome, padrao: true)
        .Ordenavel("atualizadoEm", c => c.AtualizadoEm, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("ativo", c => c.Ativo)
        .Ordenavel("criadoEm", c => c.CriadoEm)
        .FiltroTexto("nome", c => c.Nome)
        .FiltroIgual("ativo", c => c.Ativo, Booleano);

    /// <summary>O mapa da listagem deste cadastro. Padrão: o comum a todos.</summary>
    protected virtual MapaDeListagem<TEntidade> Mapa => MapaPadrao;

    /// <summary>Colunas da linha da listagem, traduzidas para SQL.</summary>
    protected abstract Expression<Func<TEntidade, TResumo>> Resumir { get; }

    /// <summary>Todos os dados do registro, para a consulta e a edição.</summary>
    protected abstract TDto Mapear(TEntidade registro);

    /// <summary>O contexto, para os cadastros que precisam consultar ou rastrear algo além do próprio registro.</summary>
    protected ClezarDbContext Contexto => db;

    /// <summary>Carrega o que o <see cref="Mapear"/> precisa além do registro (itens filhos). Padrão: nada.</summary>
    protected virtual IQueryable<TEntidade> ComDetalhes(IQueryable<TEntidade> consulta) => consulta;

    /// <summary>Copia os campos próprios do cadastro (além do nome) do pedido para o registro. Padrão: não há.</summary>
    protected virtual void Aplicar(TEntidade registro, TRequest dados)
    {
    }

    /// <summary>Confere se o que o pedido aponta (banco, conta...) existe e é desta empresa. Padrão: não aponta para nada.</summary>
    protected virtual Task<bool> ReferenciasValidasAsync(TRequest dados, CancellationToken ct) => Task.FromResult(true);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public virtual Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Set<TEntidade>().AsNoTracking().ListarAsync(Mapa, parametros, Resumir, ct);

    public async Task<ResultadoDeCadastro<TDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var registro = await ComDetalhes(db.Set<TEntidade>().AsNoTracking()).SingleOrDefaultAsync(c => c.Id == id, ct);
        return registro is null ? ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NaoEncontrado) : ResultadoDeCadastro.Ok(Mapear(registro));
    }

    public async Task<ResultadoDeCadastro<TDto>> CriarAsync(TRequest dados, CancellationToken ct)
    {
        if (!await ReferenciasValidasAsync(dados, ct))
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.ReferenciaInvalida);
        }

        var registro = new TEntidade { Nome = dados.Nome.Trim() };
        Aplicar(registro, dados);

        if (await NomeEmUsoAsync(registro.Nome, null, ct))
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NomeEmUso);
        }

        db.Set<TEntidade>().Add(registro);
        return await SalvarAsync(registro, ct);
    }

    public async Task<ResultadoDeCadastro<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct)
    {
        var registro = await ComDetalhes(db.Set<TEntidade>()).SingleOrDefaultAsync(c => c.Id == id, ct);
        if (registro is null)
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NaoEncontrado);
        }

        if (!await ReferenciasValidasAsync(dados, ct))
        {
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.ReferenciaInvalida);
        }

        registro.Nome = dados.Nome.Trim();
        Aplicar(registro, dados);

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
        var registro = await ComDetalhes(db.Set<TEntidade>()).SingleOrDefaultAsync(c => c.Id == id, ct);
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
        await AntesDeSalvarAsync(registro, ct);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo nome: o índice único decide.
            return ResultadoDeCadastro.Erro<TDto>(FalhaDeCadastro.NomeEmUso);
        }

        // O que o DTO mostra de outras tabelas (nome da categoria, do fornecedor...) só vem lendo de novo, com os detalhes.
        if (RecarregarAoSalvar)
        {
            registro = await ComDetalhes(db.Set<TEntidade>().AsNoTracking()).SingleAsync(c => c.Id == registro.Id, ct);
        }

        return ResultadoDeCadastro.Ok(Mapear(registro));
    }

    /// <summary>Ajusta outros registros na mesma gravação de criar ou atualizar. Padrão: nada.</summary>
    protected virtual Task AntesDeSalvarAsync(TEntidade registro, CancellationToken ct) => Task.CompletedTask;

    /// <summary>Verdadeiro quando o DTO mostra dados de outras tabelas (<see cref="ComDetalhes"/>): depois de gravar, o registro é lido de novo com eles.</summary>
    protected virtual bool RecarregarAoSalvar => false;

    private Task<bool> NomeEmUsoAsync(string nome, Guid? ignorarId, CancellationToken ct)
    {
        var minusculo = nome.ToLowerInvariant();

        // Tem de virar lower(nome) no SQL, igual ao índice único da migration; string.Equals não garante essa tradução.
#pragma warning disable CA1862
        return db.Set<TEntidade>().AnyAsync(c => c.Nome.ToLower() == minusculo && c.Id != ignorarId, ct);
#pragma warning restore CA1862
    }
}
