using ClezarERP.Application.Pessoas.Revendedores;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Comum.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Pessoas.Revendedores;

public sealed class RevendedorService(ClezarDbContext db) : IRevendedorService
{
    private static readonly MapaDeListagem<Revendedor> Mapa = new MapaDeListagem<Revendedor>(c => c.Id)
        .Busca(c => c.Nome, c => c.Email, c => c.Cidade)
        .BuscaDigitos(c => c.Documento, c => c.Telefone)
        // Sem ordem pedida: da data mais recente para a mais antiga, valendo a de alteração quando há e a de cadastro quando
        // não há. AtualizadoEm nasce igual ao cadastro e só muda ao alterar, então ordenar por ele já faz isso:
        // Ex.: alterado dia 25, cadastrado dia 20, alterado dia 15 (cadastrado dia 10), cadastrado dia 10, cadastrado dia 1.
        .Ordenavel("atualizadoEm", c => c.AtualizadoEm, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("nome", c => c.Nome)
        .Ordenavel("documento", c => c.Documento)
        .Ordenavel("telefone", c => c.Telefone)
        .Ordenavel("cidade", c => c.Cidade)
        .Ordenavel("ativo", c => c.Ativo)
        .Ordenavel("criadoEm", c => c.CriadoEm)
        .FiltroTexto("nome", c => c.Nome)
        .FiltroTexto("cidade", c => c.Cidade)
        .FiltroIgual("uf", c => c.Uf, t => (true, t.Trim().ToUpperInvariant()))
        .FiltroIgual("ativo", c => c.Ativo, Booleano);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public Task<PaginaDeResultado<RevendedorResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Revendedores.AsNoTracking().ListarAsync(
            Mapa,
            parametros,
            c => new RevendedorResumoDto(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo),
            ct);

    public async Task<ResultadoRevendedor<RevendedorDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var revendedor = await db.Revendedores.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return revendedor is null ? ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.NaoEncontrado) : ResultadoRevendedor.Ok(Mapear(revendedor));
    }

    public async Task<ResultadoRevendedor<RevendedorDto>> CriarAsync(RevendedorRequest dados, CancellationToken ct)
    {
        var revendedor = new Revendedor();
        Aplicar(revendedor, dados);

        if (await DocumentoEmUsoAsync(revendedor.Documento, null, ct))
        {
            return ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.DocumentoEmUso);
        }

        db.Revendedores.Add(revendedor);
        return await SalvarAsync(revendedor, ct);
    }

    public async Task<ResultadoRevendedor<RevendedorDto>> AtualizarAsync(Guid id, RevendedorRequest dados, CancellationToken ct)
    {
        var revendedor = await db.Revendedores.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (revendedor is null)
        {
            return ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.NaoEncontrado);
        }

        Aplicar(revendedor, dados);

        if (await DocumentoEmUsoAsync(revendedor.Documento, id, ct))
        {
            return ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.DocumentoEmUso);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(revendedor).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(revendedor, ct);
    }

    public async Task<ResultadoRevendedor<RevendedorDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var revendedor = await db.Revendedores.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (revendedor is null)
        {
            return ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.NaoEncontrado);
        }

        revendedor.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoRevendedor.Ok(Mapear(revendedor));
    }

    private async Task<ResultadoRevendedor<RevendedorDto>> SalvarAsync(Revendedor revendedor, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo documento: o índice único decide.
            return ResultadoRevendedor.Erro<RevendedorDto>(FalhaRevendedor.DocumentoEmUso);
        }

        return ResultadoRevendedor.Ok(Mapear(revendedor));
    }

    private Task<bool> DocumentoEmUsoAsync(string? documento, Guid? ignorarId, CancellationToken ct) =>
        documento is null
            ? Task.FromResult(false)
            : db.Revendedores.AnyAsync(c => c.Documento == documento && c.Id != ignorarId, ct);

    /// <summary>Normaliza antes de gravar: só dígitos em documento, telefone e CEP; UF em maiúsculas; e-mail em minúsculas.</summary>
    private static void Aplicar(Revendedor revendedor, RevendedorRequest d)
    {
        revendedor.Nome = d.Nome.Trim();
        revendedor.Documento = Digitos(d.Documento);
        revendedor.Telefone = Digitos(d.Telefone);
        revendedor.Cep = Digitos(d.Cep);
        revendedor.Email = Texto(d.Email)?.ToLowerInvariant();
        revendedor.Logradouro = Texto(d.Logradouro);
        revendedor.Numero = Texto(d.Numero);
        revendedor.Complemento = Texto(d.Complemento);
        revendedor.Bairro = Texto(d.Bairro);
        revendedor.Cidade = Texto(d.Cidade);
        revendedor.Uf = Texto(d.Uf)?.ToUpperInvariant();
        revendedor.Latitude = d.Latitude;
        revendedor.Longitude = d.Longitude;
        revendedor.Observacao = Texto(d.Observacao);
    }

    private static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

    private static string? Digitos(string? valor) => Documentos.SoDigitos(valor) is { Length: > 0 } d ? d : null;

    private static RevendedorDto Mapear(Revendedor c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
