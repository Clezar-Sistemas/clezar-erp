using System.Linq.Expressions;
using ClezarERP.Application.Compras.CondicoesDePagamento;
using ClezarERP.Domain.Entities.Compras;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Compras;

public sealed class CondicaoDePagamentoService(ClezarDbContext db)
    : CadastroComNomeService<CondicaoDePagamento, CondicaoDePagamentoDto, CondicaoDePagamentoResumoDto, CondicaoDePagamentoRequest>(db), ICondicaoDePagamentoService
{
    protected override Expression<Func<CondicaoDePagamento, CondicaoDePagamentoResumoDto>> Resumir =>
        f => new(f.Id, f.Nome, f.NumeroDeParcelas, f.PrimeiroVencimentoEmDias, f.IntervaloEmDias, f.Ativo);

    protected override CondicaoDePagamentoDto Mapear(CondicaoDePagamento f) =>
        new(f.Id, f.Nome, f.NumeroDeParcelas, f.PrimeiroVencimentoEmDias, f.IntervaloEmDias, f.Ativo, f.Version);

    protected override void Aplicar(CondicaoDePagamento registro, CondicaoDePagamentoRequest dados)
    {
        registro.NumeroDeParcelas = dados.NumeroDeParcelas;
        registro.PrimeiroVencimentoEmDias = dados.PrimeiroVencimentoEmDias;

        // O intervalo só existe com mais de uma parcela; com uma, fica zerado para não guardar dado sem sentido.
        registro.IntervaloEmDias = dados.NumeroDeParcelas > 1 ? dados.IntervaloEmDias : 0;
    }
}
