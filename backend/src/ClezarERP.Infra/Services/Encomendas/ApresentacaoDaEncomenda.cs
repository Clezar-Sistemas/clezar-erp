using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Services.Vendas;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>Como a encomenda aparece para quem usa: a referência (ENC-000001) e a situação do prazo.</summary>
internal static class ApresentacaoDaEncomenda
{
    public static SituacaoDoPrazo Prazo(StatusDaEncomenda status, DateOnly previsao, DateOnly hoje, DateOnly limite) =>
        status is not (StatusDaEncomenda.Aberta or StatusDaEncomenda.EmProducao or StatusDaEncomenda.Pronta) ? SituacaoDoPrazo.NoPrazo
        : previsao < hoje ? SituacaoDoPrazo.Atrasada
        : previsao <= limite ? SituacaoDoPrazo.Proxima
        : SituacaoDoPrazo.NoPrazo;

    public static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Encomenda.PrefixoPadrao(), numero);
}
