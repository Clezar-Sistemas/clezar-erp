using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Numeracao;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>Como a ficha aparece para quem usa: a referência (FIC-000001) e se o prazo de acerto passou.</summary>
internal static class ApresentacaoDaFicha
{
    public static bool EstaAtrasada(Ficha f, DateOnly hoje) => f.Status is StatusDaFicha.Aberta or StatusDaFicha.Parcial && f.PrazoDeAcerto is { } prazo && prazo < hoje;

    public static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Ficha.PrefixoPadrao(), numero);
}
