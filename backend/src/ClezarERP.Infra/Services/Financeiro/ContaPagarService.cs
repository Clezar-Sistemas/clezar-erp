using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Financeiro;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>Contas a pagar. Aluguel, luz e imposto não têm fornecedor; compra a prazo usa a condição de pagamento (30/60/90) de Compras.</summary>
public sealed class ContaPagarService(ClezarDbContext db, INumeracao numeracao, TimeProvider relogio)
    : TituloService<ContaPagar, BaixaDePagar, ContaPagarDto, ContaPagarRequest>(db, numeracao, relogio), IContaPagarService
{
    protected override TipoDeNumeracao TipoDeNumeracao => TipoDeNumeracao.ContaPagar;

    protected override int SentidoNaConta => -1;

    protected override IQueryable<ContaPagar> ParaLeitura => Contexto.ContasAPagar.AsNoTracking()
        .Include(t => t.Fornecedor).Include(t => t.CategoriaFinanceira).Include(t => t.Baixas).ThenInclude(b => b.MeioDePagamento);

    protected override IQueryable<BaixaDePagar> BaixasDo(Guid tituloId) =>
        Contexto.BaixasDePagar.AsNoTracking().Include(b => b.ContaBancaria).Include(b => b.MeioDePagamento).Where(b => b.ContaPagarId == tituloId);

    protected override Guid TituloDaBaixa(BaixaDePagar baixa) => baixa.ContaPagarId;

    protected override MapaDeListagem<ContaPagar> CriarMapa(DateOnly hoje) =>
        ComFiltrosDeTitulo(new MapaDeListagem<ContaPagar>(t => t.Id).Busca(t => t.Descricao, t => t.Fornecedor!.Nome), hoje)
            .Ordenavel("fornecedor", t => t.Fornecedor!.Nome)
            .FiltroIgual("fornecedorId", t => t.FornecedorId, texto => (Guid.TryParse(texto, out var id), (Guid?)id));

    protected override ContaPagarDto Mapear(ContaPagar t, DateOnly hoje) => new(
        t.Id,
        t.Numero,
        Referencia.DaParcela(TipoDeNumeracao.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas),
        t.Descricao,
        t.Parcela,
        t.TotalDeParcelas,
        t.Vencimento,
        t.Valor,
        t.ValorBaixado,
        t.Saldo,
        t.Status,
        t.EstaAtrasado(hoje),
        t.FornecedorId,
        t.Fornecedor?.Nome,
        t.CategoriaFinanceiraId,
        t.CategoriaFinanceira?.Nome,
        t.OrigemTipo,
        t.OrigemId,
        t.Observacao,
        // A conta a pagar não nasce com meio: é o da baixa mais recente.
        t.Baixas.Where(b => !b.Estornada).OrderByDescending(b => b.Data).Select(b => b.MeioDePagamento?.Nome).FirstOrDefault(n => n != null));

    protected override BaixaDto Mapear(BaixaDePagar b) => new(
        b.Id, b.Data, b.Valor, b.Juros, b.Multa, b.Desconto, null, b.ValorMovimentado, b.ContaBancariaId, b.ContaBancaria.Nome, b.MeioDePagamentoId, b.MeioDePagamento?.Nome, b.Observacao, b.EstornadaEm, b.MotivoDoEstorno);

    protected override (BaixaDePagar? Baixa, string? Campo, string? Erro) NovaBaixa(ContaPagar titulo, BaixaRequest dados)
    {
        if (dados.Taxa is not null)
        {
            return (null, "taxa", "Taxa de operadora só existe no recebimento.");
        }

        return (new BaixaDePagar
        {
            ContaPagarId = titulo.Id,
            Data = dados.Data,
            Valor = dados.Valor,
            Juros = dados.Juros,
            Multa = dados.Multa,
            Desconto = dados.Desconto,
            ContaBancariaId = dados.ContaBancariaId,
            MeioDePagamentoId = dados.MeioDePagamentoId,
            Observacao = dados.Observacao,
        }, null, null);
    }

    public override Task<ResultadoDeTitulo<IReadOnlyList<ContaPagarDto>>> CriarAsync(ContaPagarRequest dados, CancellationToken ct) => CriarComOrigemAsync(dados, null, null, ct);

    public Task<ResultadoDeTitulo<IReadOnlyList<ContaPagarDto>>> CriarDeOrigemAsync(ContaPagarRequest dados, string origemTipo, Guid origemId, CancellationToken ct) =>
        CriarComOrigemAsync(dados, origemTipo, origemId, ct);

    public async Task<ResultadoDeTitulo<int>> CancelarDeOrigemAsync(string origemTipo, Guid origemId, CancellationToken ct)
    {
        var titulos = await Contexto.ContasAPagar
            .Where(t => t.OrigemTipo == origemTipo && t.OrigemId == origemId && t.Status != StatusDoTitulo.Cancelado)
            .ToListAsync(ct);

        if (titulos.Any(t => !t.PodeCancelar))
        {
            return ResultadoDeTitulo.NaoPermitido<int>("Há parcela já paga ou com baixa. Estorne as baixas antes de cancelar.");
        }

        titulos.ForEach(t => t.Cancelar());
        return await SalvarAsync(ct) ? ResultadoDeTitulo.Ok(titulos.Count) : ResultadoDeTitulo.Conflito<int>();
    }

    private async Task<ResultadoDeTitulo<IReadOnlyList<ContaPagarDto>>> CriarComOrigemAsync(ContaPagarRequest dados, string? origemTipo, Guid? origemId, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDeTitulo<IReadOnlyList<ContaPagarDto>> Falha(string campo, string erro) => ResultadoDeTitulo.Invalido<IReadOnlyList<ContaPagarDto>>(campo, erro);

        if (dados.FornecedorId is { } fornecedorId && !await Contexto.Fornecedores.AnyAsync(f => f.Id == fornecedorId && f.Ativo, ct))
        {
            return Falha("fornecedorId", "O fornecedor não foi encontrado ou está desativado.");
        }

        if (await ConferirCategoriaAsync(dados.CategoriaFinanceiraId, NaturezaFinanceira.Despesa, ct) is { } categoriaInvalida)
        {
            return Falha(categoriaInvalida.Campo, categoriaInvalida.Erro);
        }

        IReadOnlyList<ParcelaCalculada> parcelas;
        if (dados.CondicaoDePagamentoId is { } condicaoId)
        {
            if (dados.Parcelas is not null || dados.PrimeiroVencimento is not null)
            {
                return Falha("condicaoDePagamentoId", "Com condição de pagamento, as parcelas e os vencimentos vêm dela.");
            }

            var condicao = await Contexto.CondicoesDePagamento.AsNoTracking().FirstOrDefaultAsync(c => c.Id == condicaoId, ct);
            if (condicao is not { Ativo: true })
            {
                return Falha("condicaoDePagamentoId", condicao is null ? "A condição de pagamento não foi encontrada." : "A condição de pagamento está desativada.");
            }

            parcelas = Parcelamento.PorIntervalo(dados.Valor, condicao.NumeroDeParcelas, dados.Emissao, condicao.PrimeiroVencimentoEmDias, condicao.IntervaloEmDias);
        }
        else
        {
            parcelas = Parcelamento.Mensais(dados.Valor, dados.Parcelas ?? 1, dados.PrimeiroVencimento ?? dados.Emissao);
        }

        var titulos = parcelas.Select(p => new ContaPagar
        {
            FornecedorId = dados.FornecedorId,
            Descricao = dados.Descricao.Trim(),
            Parcela = p.Numero,
            TotalDeParcelas = parcelas.Count,
            Vencimento = p.Vencimento,
            Valor = p.Valor,
            CategoriaFinanceiraId = dados.CategoriaFinanceiraId,
            OrigemTipo = origemTipo,
            OrigemId = origemId,
            Observacao = dados.Observacao,
        }).ToList();

        return await GravarAsync(titulos, ct);
    }
}
