using ClezarERP.Application.Pessoas.Fornecedores;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Comum.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Pessoas.Fornecedores;

public sealed class FornecedorService(ClezarDbContext db) : IFornecedorService
{
    private static readonly MapaDeListagem<Fornecedor> Mapa = new MapaDeListagem<Fornecedor>(c => c.Id)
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

    public Task<PaginaDeResultado<FornecedorResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Fornecedores.AsNoTracking().ListarAsync(
            Mapa,
            parametros,
            c => new FornecedorResumoDto(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo),
            ct);

    public async Task<ResultadoFornecedor<FornecedorDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var fornecedor = await db.Fornecedores.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return fornecedor is null ? ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.NaoEncontrado) : ResultadoFornecedor.Ok(Mapear(fornecedor));
    }

    public async Task<ResultadoFornecedor<FornecedorDto>> CriarAsync(FornecedorRequest dados, CancellationToken ct)
    {
        var fornecedor = new Fornecedor();
        Aplicar(fornecedor, dados);

        if (await DocumentoEmUsoAsync(fornecedor.Documento, null, ct))
        {
            return ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.DocumentoEmUso);
        }

        db.Fornecedores.Add(fornecedor);
        return await SalvarAsync(fornecedor, ct);
    }

    public async Task<ResultadoFornecedor<FornecedorDto>> AtualizarAsync(Guid id, FornecedorRequest dados, CancellationToken ct)
    {
        var fornecedor = await db.Fornecedores.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (fornecedor is null)
        {
            return ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.NaoEncontrado);
        }

        Aplicar(fornecedor, dados);

        if (await DocumentoEmUsoAsync(fornecedor.Documento, id, ct))
        {
            return ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.DocumentoEmUso);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(fornecedor).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(fornecedor, ct);
    }

    public async Task<ResultadoFornecedor<FornecedorDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var fornecedor = await db.Fornecedores.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (fornecedor is null)
        {
            return ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.NaoEncontrado);
        }

        fornecedor.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoFornecedor.Ok(Mapear(fornecedor));
    }

    private async Task<ResultadoFornecedor<FornecedorDto>> SalvarAsync(Fornecedor fornecedor, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo documento: o índice único decide.
            return ResultadoFornecedor.Erro<FornecedorDto>(FalhaFornecedor.DocumentoEmUso);
        }

        return ResultadoFornecedor.Ok(Mapear(fornecedor));
    }

    private Task<bool> DocumentoEmUsoAsync(string? documento, Guid? ignorarId, CancellationToken ct) =>
        documento is null
            ? Task.FromResult(false)
            : db.Fornecedores.AnyAsync(c => c.Documento == documento && c.Id != ignorarId, ct);

    /// <summary>Normaliza antes de gravar: só dígitos em documento, telefone e CEP; UF em maiúsculas; e-mail em minúsculas.</summary>
    private static void Aplicar(Fornecedor fornecedor, FornecedorRequest d)
    {
        fornecedor.Nome = d.Nome.Trim();
        fornecedor.Documento = Digitos(d.Documento);
        fornecedor.Telefone = Digitos(d.Telefone);
        fornecedor.Cep = Digitos(d.Cep);
        fornecedor.Email = Texto(d.Email)?.ToLowerInvariant();
        fornecedor.Logradouro = Texto(d.Logradouro);
        fornecedor.Numero = Texto(d.Numero);
        fornecedor.Complemento = Texto(d.Complemento);
        fornecedor.Bairro = Texto(d.Bairro);
        fornecedor.Cidade = Texto(d.Cidade);
        fornecedor.Uf = Texto(d.Uf)?.ToUpperInvariant();
        fornecedor.Latitude = d.Latitude;
        fornecedor.Longitude = d.Longitude;
        fornecedor.Observacao = Texto(d.Observacao);
    }

    private static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

    private static string? Digitos(string? valor) => Documentos.SoDigitos(valor) is { Length: > 0 } d ? d : null;

    private static FornecedorDto Mapear(Fornecedor c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
