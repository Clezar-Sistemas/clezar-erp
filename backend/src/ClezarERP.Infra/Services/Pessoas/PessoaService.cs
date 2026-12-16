using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Pessoas;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Pessoas;

/// <summary>
/// Regras de todo cadastro de pessoa: listar, obter, criar, atualizar e ativar/desativar, com documento único por empresa,
/// normalização dos dados e controle de edição concorrente. Cada cadastro só diz como mostrar a pessoa
/// (<see cref="Resumir"/> e <see cref="Mapear"/>); o resto é igual para todos.
/// </summary>
public abstract class PessoaService<TPessoa, TDto, TResumo, TRequest>(ClezarDbContext db) : IPessoaService<TDto, TResumo, TRequest>
    where TPessoa : Pessoa, new()
    where TDto : IPessoaDto
    where TRequest : IPessoaRequest
{
    private static readonly MapaDeListagem<TPessoa> MapaPorNome = CriarMapa(ordemPadraoPorData: false);

    private static readonly MapaDeListagem<TPessoa> MapaPorData = CriarMapa(ordemPadraoPorData: true);

    private static MapaDeListagem<TPessoa> CriarMapa(bool ordemPadraoPorData) => new MapaDeListagem<TPessoa>(c => c.Id)
        .Busca(c => c.Nome, c => c.Email, c => c.Cidade)
        .BuscaDigitos(c => c.Documento, c => c.Telefone)
        // Por data (só o cliente): da data mais recente para a mais antiga, valendo a de alteração quando há e a de cadastro quando
        // não há. AtualizadoEm nasce igual ao cadastro e só muda ao alterar, então ordenar por ele já faz isso:
        // Ex.: alterado dia 25, cadastrado dia 20, alterado dia 15 (cadastrado dia 10), cadastrado dia 10, cadastrado dia 1.
        .Ordenavel("atualizadoEm", c => c.AtualizadoEm, padrao: ordemPadraoPorData, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("nome", c => c.Nome, padrao: !ordemPadraoPorData)
        .Ordenavel("documento", c => c.Documento)
        .Ordenavel("telefone", c => c.Telefone)
        .Ordenavel("cidade", c => c.Cidade)
        .Ordenavel("ativo", c => c.Ativo)
        .Ordenavel("criadoEm", c => c.CriadoEm)
        .FiltroTexto("nome", c => c.Nome)
        .FiltroTexto("cidade", c => c.Cidade)
        .FiltroIgual("uf", c => c.Uf, t => (true, t.Trim().ToUpperInvariant()))
        .FiltroIgual("ativo", c => c.Ativo, Booleano);

    /// <summary>
    /// Sem ordem pedida, a listagem vem por data (a mais recente primeiro) em vez de em ordem alfabética. Só o cliente quer isso:
    /// quem acabou de ser atendido ou cadastrado vem no topo. Os demais cadastros ficam em ordem alfabética.
    /// </summary>
    protected virtual bool OrdemPadraoPorData => false;

    /// <summary>Colunas da linha da listagem, traduzidas para SQL.</summary>
    protected abstract Expression<Func<TPessoa, TResumo>> Resumir { get; }

    /// <summary>Todos os dados da pessoa, para a consulta e a edição.</summary>
    protected abstract TDto Mapear(TPessoa pessoa);

    /// <summary>Campos que só um tipo de pessoa tem (a comissão padrão do revendedor). Roda logo depois da normalização comum.</summary>
    protected virtual void AplicarEspecifico(TPessoa pessoa, TRequest dados)
    {
    }

    /// <summary>Grava o cadastro novo ou alterado. Quem tem algo além da linha no banco (a foto do cliente) envolve esta gravação.</summary>
    protected virtual Task<ResultadoPessoa<TDto>> GravarAsync(TPessoa pessoa, TRequest dados, CancellationToken ct) => SalvarAsync(pessoa, ct);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public virtual Task<PaginaDeResultado<TResumo>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Set<TPessoa>().AsNoTracking().ListarAsync(OrdemPadraoPorData ? MapaPorData : MapaPorNome, parametros, Resumir, ct);

    public async Task<ResultadoPessoa<TDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var pessoa = await db.Set<TPessoa>().AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return pessoa is null ? ResultadoPessoa.Erro<TDto>(FalhaPessoa.NaoEncontrado) : ResultadoPessoa.Ok(Mapear(pessoa));
    }

    public async Task<ResultadoPessoa<TDto>> CriarAsync(TRequest dados, CancellationToken ct)
    {
        var pessoa = new TPessoa();
        Aplicar(pessoa, dados);
        AplicarEspecifico(pessoa, dados);

        if (await DocumentoEmUsoAsync(pessoa.Documento, null, ct))
        {
            return ResultadoPessoa.Erro<TDto>(FalhaPessoa.DocumentoEmUso);
        }

        db.Set<TPessoa>().Add(pessoa);
        return await GravarAsync(pessoa, dados, ct);
    }

    public async Task<ResultadoPessoa<TDto>> AtualizarAsync(Guid id, TRequest dados, CancellationToken ct)
    {
        var pessoa = await db.Set<TPessoa>().SingleOrDefaultAsync(c => c.Id == id, ct);
        if (pessoa is null)
        {
            return ResultadoPessoa.Erro<TDto>(FalhaPessoa.NaoEncontrado);
        }

        Aplicar(pessoa, dados);
        AplicarEspecifico(pessoa, dados);

        if (await DocumentoEmUsoAsync(pessoa.Documento, id, ct))
        {
            return ResultadoPessoa.Erro<TDto>(FalhaPessoa.DocumentoEmUso);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(pessoa).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await GravarAsync(pessoa, dados, ct);
    }

    public async Task<ResultadoPessoa<TDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var pessoa = await db.Set<TPessoa>().SingleOrDefaultAsync(c => c.Id == id, ct);
        if (pessoa is null)
        {
            return ResultadoPessoa.Erro<TDto>(FalhaPessoa.NaoEncontrado);
        }

        pessoa.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoPessoa.Ok(Mapear(pessoa));
    }

    private async Task<ResultadoPessoa<TDto>> SalvarAsync(TPessoa pessoa, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo documento: o índice único decide.
            return ResultadoPessoa.Erro<TDto>(FalhaPessoa.DocumentoEmUso);
        }

        return ResultadoPessoa.Ok(Mapear(pessoa));
    }

    private Task<bool> DocumentoEmUsoAsync(string? documento, Guid? ignorarId, CancellationToken ct) =>
        documento is null
            ? Task.FromResult(false)
            : db.Set<TPessoa>().AnyAsync(c => c.Documento == documento && c.Id != ignorarId, ct);

    /// <summary>Normaliza antes de gravar: só dígitos em documento, telefone e CEP; UF em maiúsculas; e-mail em minúsculas.</summary>
    private static void Aplicar(TPessoa pessoa, TRequest d)
    {
        pessoa.Nome = d.Nome.Trim();
        pessoa.Documento = Digitos(d.Documento);
        pessoa.Telefone = Digitos(d.Telefone);
        pessoa.Cep = Digitos(d.Cep);
        pessoa.Email = Texto(d.Email)?.ToLowerInvariant();
        pessoa.Logradouro = Texto(d.Logradouro);
        pessoa.Numero = Texto(d.Numero);
        pessoa.Complemento = Texto(d.Complemento);
        pessoa.Bairro = Texto(d.Bairro);
        pessoa.Cidade = Texto(d.Cidade);
        pessoa.Uf = Texto(d.Uf)?.ToUpperInvariant();
        pessoa.Latitude = d.Latitude;
        pessoa.Longitude = d.Longitude;
        pessoa.Observacao = Texto(d.Observacao);
    }

    private static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

    private static string? Digitos(string? valor) => Documentos.SoDigitos(valor) is { Length: > 0 } d ? d : null;
}
