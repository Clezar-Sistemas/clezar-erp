using System.Linq.Expressions;
using ClezarERP.Application.Impressao;
using ClezarERP.Domain.Entities.Impressao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Impressao;

public sealed class EspelhoDeImpressaoService(ClezarDbContext db)
    : CadastroComNomeService<EspelhoDeImpressao, EspelhoDeImpressaoDto, EspelhoDeImpressaoDto, EspelhoDeImpressaoRequest>(db), IEspelhoDeImpressaoService
{
    private static readonly MapaDeListagem<EspelhoDeImpressao> MapaDosEspelhos = CriarMapaBase().FiltroIgual("tipo", e => e.Tipo, texto => (true, texto));

    protected override MapaDeListagem<EspelhoDeImpressao> Mapa => MapaDosEspelhos;

    protected override Expression<Func<EspelhoDeImpressao, EspelhoDeImpressaoDto>> Resumir =>
        e => new(e.Id, e.Nome, e.Ativo, e.Version, e.Tipo, e.Padrao, e.Configuracao);

    protected override void Aplicar(EspelhoDeImpressao registro, EspelhoDeImpressaoRequest dados)
    {
        registro.Tipo = dados.Tipo;
        registro.Padrao = dados.Padrao;
        registro.Configuracao = dados.Configuracao;
    }

    protected override EspelhoDeImpressaoDto Mapear(EspelhoDeImpressao e) => new(e.Id, e.Nome, e.Ativo, e.Version, e.Tipo, e.Padrao, e.Configuracao);

    /// <summary>O padrão é um só por tipo: quem vira padrão tira o dos outros, na mesma gravação.</summary>
    protected override async Task AntesDeSalvarAsync(EspelhoDeImpressao registro, CancellationToken ct)
    {
        if (!registro.Padrao)
        {
            return;
        }

        var outros = await Contexto.Set<EspelhoDeImpressao>().Where(e => e.Padrao && e.Tipo == registro.Tipo && e.Id != registro.Id).ToListAsync(ct);
        foreach (var outro in outros)
        {
            outro.Padrao = false;
        }
    }
}
