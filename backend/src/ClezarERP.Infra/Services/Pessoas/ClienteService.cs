using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Pessoas;
using ClezarERP.Application.Pessoas.Clientes;
using ClezarERP.Domain.Entities.Pessoas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Pessoas;

public sealed class ClienteService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento)
    : PessoaService<Cliente, ClienteDto, ClienteResumoDto, ClienteRequest>(db), IClienteService
{
    private readonly ClezarDbContext _db = db;

    // Cliente é o único que lista, sem ordem pedida, pelo que mudou por último (os outros cadastros, em ordem alfabética).
    protected override bool OrdemPadraoPorData => true;

    protected override Expression<Func<Cliente, ClienteResumoDto>> Resumir => c => new(c.Id, c.Nome, c.Documento, c.Telefone, c.Cidade, c.Uf, c.Ativo, c.FotoChave);

    protected override ClienteDto Mapear(Cliente c) => new(
        c.Id, c.Nome, c.Documento, c.Telefone, c.Email, c.Cep, c.Logradouro, c.Numero,
        c.Complemento, c.Bairro, c.Cidade, c.Uf, c.Latitude, c.Longitude, c.Observacao, c.Ativo, c.Version, Url(c.FotoChave));

    public override async Task<PaginaDeResultado<ClienteResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        // O banco devolve a chave do arquivo; o endereço é montado depois, fora da consulta.
        var pagina = await base.ListarAsync(parametros, ct);
        return new PaginaDeResultado<ClienteResumoDto>([.. pagina.Itens.Select(c => c with { FotoUrl = Url(c.FotoUrl) })], pagina.Total);
    }

    protected override async Task<ResultadoPessoa<ClienteDto>> GravarAsync(Cliente pessoa, ClienteRequest dados, CancellationToken ct)
    {
        var troca = await TrocaDeFoto.PrepararAsync(armazenamento, pessoa, dados.Foto, $"{_db.EmpresaAtual}", ct);
        if (troca is null)
        {
            return ResultadoPessoa.Erro<ClienteDto>(FalhaPessoa.FotoInvalida);
        }

        ResultadoPessoa<ClienteDto> resultado;
        try
        {
            resultado = await base.GravarAsync(pessoa, dados, ct);
        }
        catch
        {
            await troca.DesfazerAsync();
            throw;
        }

        if (resultado.Sucesso)
        {
            await troca.ConcluirAsync(ct);
        }
        else
        {
            await troca.DesfazerAsync();
        }

        return resultado;
    }

    private string? Url(string? chave) => chave is null ? null : armazenamento.UrlDe(chave);
}
