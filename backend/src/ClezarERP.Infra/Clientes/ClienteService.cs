using ClezarERP.Application.Clientes;
using ClezarERP.Application.Listagem;
using ClezarERP.Domain.Documentos;
using ClezarERP.Domain.Entities;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Clientes;

public sealed class ClienteService(ClezarDbContext db) : IClienteService
{
    private static readonly MapaDeListagem<Cliente> Mapa = new MapaDeListagem<Cliente>(c => c.Id)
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
        .Ordenavel("ehRevendedora", c => c.EhRevendedora)
        .Ordenavel("ativo", c => c.Ativo)
        .Ordenavel("criadoEm", c => c.CriadoEm)
        .FiltroTexto("nome", c => c.Nome)
        .FiltroTexto("cidade", c => c.Cidade)
        .FiltroIgual("uf", c => c.Uf, t => (true, t.Trim().ToUpperInvariant()))
        .FiltroIgual("ehRevendedora", c => c.EhRevendedora, Booleano)
        .FiltroIgual("ativo", c => c.Ativo, Booleano);

    private static (bool Ok, bool Valor) Booleano(string texto) => bool.TryParse(texto, out var valor) ? (true, valor) : (false, false);

    public Task<PaginaDeResultado<ClienteResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.Clientes.AsNoTracking().ListarAsync(
            Mapa,
            parametros,
            c => new ClienteResumoDto(c.Id, c.Nome, c.EhRevendedora, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo),
            ct);

    public async Task<ResultadoCliente<ClienteDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var cliente = await db.Clientes.AsNoTracking().SingleOrDefaultAsync(c => c.Id == id, ct);
        return cliente is null ? ResultadoCliente.Erro<ClienteDto>(FalhaCliente.NaoEncontrado) : ResultadoCliente.Ok(Mapear(cliente));
    }

    public async Task<ResultadoCliente<ClienteDto>> CriarAsync(ClienteRequest dados, CancellationToken ct)
    {
        var cliente = new Cliente();
        Aplicar(cliente, dados);

        if (await DocumentoEmUsoAsync(cliente.Documento, null, ct))
        {
            return ResultadoCliente.Erro<ClienteDto>(FalhaCliente.DocumentoEmUso);
        }

        db.Clientes.Add(cliente);
        return await SalvarAsync(cliente, ct);
    }

    public async Task<ResultadoCliente<ClienteDto>> AtualizarAsync(Guid id, ClienteRequest dados, CancellationToken ct)
    {
        var cliente = await db.Clientes.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (cliente is null)
        {
            return ResultadoCliente.Erro<ClienteDto>(FalhaCliente.NaoEncontrado);
        }

        Aplicar(cliente, dados);

        if (await DocumentoEmUsoAsync(cliente.Documento, id, ct))
        {
            return ResultadoCliente.Erro<ClienteDto>(FalhaCliente.DocumentoEmUso);
        }

        // Quem editou partiu de uma versão: se outra pessoa salvou no meio, o banco recusa (409), sem sobrescrever.
        db.Entry(cliente).Property(c => c.Version).OriginalValue = dados.Versao!.Value;
        return await SalvarAsync(cliente, ct);
    }

    public async Task<ResultadoCliente<ClienteDto>> AlterarSituacaoAsync(Guid id, bool ativo, CancellationToken ct)
    {
        var cliente = await db.Clientes.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (cliente is null)
        {
            return ResultadoCliente.Erro<ClienteDto>(FalhaCliente.NaoEncontrado);
        }

        cliente.Ativo = ativo;
        await db.SaveChangesAsync(ct);
        return ResultadoCliente.Ok(Mapear(cliente));
    }

    private async Task<ResultadoCliente<ClienteDto>> SalvarAsync(Cliente cliente, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Duas gravações simultâneas com o mesmo documento: o índice único decide.
            return ResultadoCliente.Erro<ClienteDto>(FalhaCliente.DocumentoEmUso);
        }

        return ResultadoCliente.Ok(Mapear(cliente));
    }

    private Task<bool> DocumentoEmUsoAsync(string? documento, Guid? ignorarId, CancellationToken ct) =>
        documento is null
            ? Task.FromResult(false)
            : db.Clientes.AnyAsync(c => c.Documento == documento && c.Id != ignorarId, ct);

    /// <summary>Normaliza antes de gravar: só dígitos em documento, telefone e CEP; UF em maiúsculas; e-mail em minúsculas.</summary>
    private static void Aplicar(Cliente cliente, ClienteRequest d)
    {
        cliente.Nome = d.Nome.Trim();
        cliente.EhRevendedora = d.EhRevendedora;
        cliente.Documento = Digitos(d.Documento);
        cliente.Telefone = Digitos(d.Telefone);
        cliente.Cep = Digitos(d.Cep);
        cliente.Email = Texto(d.Email)?.ToLowerInvariant();
        cliente.Logradouro = Texto(d.Logradouro);
        cliente.Numero = Texto(d.Numero);
        cliente.Complemento = Texto(d.Complemento);
        cliente.Bairro = Texto(d.Bairro);
        cliente.Cidade = Texto(d.Cidade);
        cliente.Uf = Texto(d.Uf)?.ToUpperInvariant();
        cliente.Latitude = d.Latitude;
        cliente.Longitude = d.Longitude;
        cliente.Observacao = Texto(d.Observacao);
    }

    private static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

    private static string? Digitos(string? valor) => Documentos.SoDigitos(valor) is { Length: > 0 } d ? d : null;

    private static ClienteDto Mapear(Cliente c) => new(
        c.Id, c.Nome, c.EhRevendedora, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version);
}
