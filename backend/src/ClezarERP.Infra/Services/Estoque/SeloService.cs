using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Selos;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Estoque;

public sealed class SeloService(ClezarDbContext db, IArmazenamentoDeImagens armazenamento)
    : CadastroComNomeService<Selo, SeloDto, SeloResumoDto, SeloRequest>(db), ISeloService
{
    // O banco devolve a chave do arquivo (no lugar do endereço); o endereço é montado depois, fora da consulta.
    protected override Expression<Func<Selo, SeloResumoDto>> Resumir => s => new(s.Id, s.Nome, s.Ativo, s.ImagemChave);

    public override async Task<PaginaDeResultado<SeloResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var pagina = await base.ListarAsync(parametros, ct);
        return new PaginaDeResultado<SeloResumoDto>([.. pagina.Itens.Select(s => s with { ImagemUrl = Url(s.ImagemUrl) })], pagina.Total);
    }

    protected override SeloDto Mapear(Selo s) => new(s.Id, s.Nome, s.Ativo, s.Version, Url(s.ImagemChave));

    private string? Url(string? chave) => chave is null ? null : armazenamento.UrlDe(chave);
}
