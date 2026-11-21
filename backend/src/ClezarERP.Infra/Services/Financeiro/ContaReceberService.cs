using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Financeiro;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// Contas a receber. Quem vende escolhe o meio, as parcelas que o cliente combinou e a bandeira; o prazo e a taxa vêm do cadastro do
/// meio e ficam copiados no título. As parcelas da venda e o recebimento são coisas separadas: se a operadora antecipa, a venda em 3x
/// vira um título só, mas a taxa é a de 3x.
/// </summary>
public sealed class ContaReceberService(ClezarDbContext db, INumeracao numeracao, TimeProvider relogio)
    : TituloService<ContaReceber, BaixaDeReceber, ContaReceberDto, ContaReceberRequest>(db, numeracao, relogio), IContaReceberService
{
    protected override TipoDeNumeracao TipoDeNumeracao => TipoDeNumeracao.ContaReceber;

    protected override int SentidoNaConta => 1;

    protected override IQueryable<ContaReceber> ParaLeitura => Contexto.ContasAReceber.AsNoTracking()
        .Include(t => t.Cliente).Include(t => t.Revendedor).Include(t => t.CategoriaFinanceira).Include(t => t.MeioDePagamento);

    protected override IQueryable<BaixaDeReceber> BaixasDo(Guid tituloId) =>
        Contexto.BaixasDeReceber.AsNoTracking().Include(b => b.ContaBancaria).Include(b => b.MeioDePagamento).Where(b => b.ContaReceberId == tituloId);

    protected override Guid TituloDaBaixa(BaixaDeReceber baixa) => baixa.ContaReceberId;

    protected override MapaDeListagem<ContaReceber> CriarMapa(DateOnly hoje) =>
        ComFiltrosDeTitulo(new MapaDeListagem<ContaReceber>(t => t.Id).Busca(t => t.Descricao, t => t.Cliente!.Nome, t => t.Revendedor!.Nome), hoje)
            .Ordenavel("pessoa", t => t.Cliente != null ? t.Cliente.Nome : t.Revendedor!.Nome)
            .FiltroIgual("clienteId", t => t.ClienteId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
            .FiltroIgual("revendedorId", t => t.RevendedorId, texto => (Guid.TryParse(texto, out var id), (Guid?)id));

    protected override ContaReceberDto Mapear(ContaReceber t, DateOnly hoje) => new(
        t.Id,
        t.Numero,
        Referencia.Formatar(TipoDeNumeracao.PrefixoPadrao(), t.Numero),
        t.Descricao,
        t.Parcela,
        t.TotalDeParcelas,
        t.Vencimento,
        t.Valor,
        t.ValorBaixado,
        t.Saldo,
        t.Status,
        t.EstaAtrasado(hoje),
        t.ClienteId,
        t.RevendedorId,
        t.Cliente?.Nome ?? t.Revendedor?.Nome ?? "",
        t.CategoriaFinanceiraId,
        t.CategoriaFinanceira?.Nome,
        t.MeioDePagamentoId,
        t.MeioDePagamento?.Nome,
        t.Bandeira,
        t.ParcelasNoCartao,
        t.TaxaPercentual,
        t.ValorLiquidoPrevisto,
        t.OrigemTipo,
        t.OrigemId,
        t.Observacao);

    protected override BaixaDto Mapear(BaixaDeReceber b) => new(
        b.Id, b.Data, b.Valor, b.Juros, b.Multa, b.Desconto, b.Taxa, b.ValorMovimentado, b.ContaBancariaId, b.ContaBancaria.Nome, b.MeioDePagamentoId, b.MeioDePagamento?.Nome, b.Observacao, b.EstornadaEm, b.MotivoDoEstorno);

    protected override (BaixaDeReceber? Baixa, string? Campo, string? Erro) NovaBaixa(ContaReceber titulo, BaixaRequest dados)
    {
        // Sem taxa informada, vale a copiada no título: a parte da taxa que cabe neste valor.
        var taxa = dados.Taxa ?? (titulo.TaxaPercentual is { } percentual ? Arredondar(dados.Valor * percentual / 100m) : 0m);
        var baixa = new BaixaDeReceber
        {
            ContaReceberId = titulo.Id,
            Data = dados.Data,
            Valor = dados.Valor,
            Juros = dados.Juros,
            Multa = dados.Multa,
            Desconto = dados.Desconto,
            Taxa = taxa,
            ContaBancariaId = dados.ContaBancariaId,
            MeioDePagamentoId = dados.MeioDePagamentoId ?? titulo.MeioDePagamentoId,
            Observacao = dados.Observacao,
        };
        return (baixa, null, null);
    }

    public override async Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> CriarAsync(ContaReceberRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>> Falha(string campo, string erro) => ResultadoDeTitulo.Invalido<IReadOnlyList<ContaReceberDto>>(campo, erro);

        if ((dados.ClienteId is null) == (dados.RevendedorId is null))
        {
            return Falha("clienteId", "Informe o cliente ou o revendedor (um dos dois).");
        }

        if (dados.ClienteId is { } clienteId && !await Contexto.Clientes.AnyAsync(c => c.Id == clienteId && c.Ativo, ct))
        {
            return Falha("clienteId", "O cliente não foi encontrado ou está desativado.");
        }

        if (dados.RevendedorId is { } revendedorId && !await Contexto.Revendedores.AnyAsync(r => r.Id == revendedorId && r.Ativo, ct))
        {
            return Falha("revendedorId", "O revendedor não foi encontrado ou está desativado.");
        }

        if (await ConferirCategoriaAsync(dados.CategoriaFinanceiraId, NaturezaFinanceira.Receita, ct) is { } categoriaInvalida)
        {
            return Falha(categoriaInvalida.Campo, categoriaInvalida.Erro);
        }

        MeioDePagamento? meio = null;
        if (dados.MeioDePagamentoId is { } meioId)
        {
            meio = await Contexto.MeiosDePagamento.AsNoTracking().Include(m => m.Taxas).FirstOrDefaultAsync(m => m.Id == meioId, ct);
            if (meio is not { Ativo: true })
            {
                return Falha("meioDePagamentoId", meio is null ? "O meio de pagamento não foi encontrado." : "O meio de pagamento está desativado.");
            }

            if (dados.Parcelas > 1 && !meio.AceitaParcelas)
            {
                return Falha("parcelas", $"{meio.Nome} não aceita parcelas.");
            }

            if (meio.Tipo.EhCartao() && dados.Parcelas > 24)
            {
                return Falha("parcelas", "No cartão, o máximo é 24 parcelas.");
            }
        }

        var vencimento = dados.PrimeiroVencimento ?? DiasUteis.Somar(dados.Emissao, meio?.PrazoEmDiasUteis ?? 0);
        var ehCartao = meio?.Tipo.EhCartao() == true;
        var bandeira = ehCartao ? dados.Bandeira ?? BandeiraDeCartao.Qualquer : (BandeiraDeCartao?)null;
        var taxa = ehCartao ? TaxaDe(meio!, bandeira!.Value, dados.Parcelas) : null;

        // A operadora antecipa no crédito parcelado: o cliente paga em n vezes, mas o dinheiro cai de uma só.
        var umSoTitulo = ehCartao && meio!.Tipo == MetodoDePagamento.CartaoDeCredito && meio.Modo == ModoDeRecebimento.TudoJunto;
        var parcelas = umSoTitulo ? [new ParcelaCalculada(1, vencimento, dados.Valor)] : Parcelamento.Mensais(dados.Valor, dados.Parcelas, vencimento);

        var titulos = parcelas.Select(p => new ContaReceber
        {
            ClienteId = dados.ClienteId,
            RevendedorId = dados.RevendedorId,
            Descricao = dados.Descricao.Trim(),
            Parcela = p.Numero,
            TotalDeParcelas = parcelas.Count,
            Vencimento = p.Vencimento,
            Valor = p.Valor,
            CategoriaFinanceiraId = dados.CategoriaFinanceiraId,
            MeioDePagamentoId = meio?.Id,
            Bandeira = bandeira,
            ParcelasNoCartao = ehCartao ? dados.Parcelas : null,
            TaxaPercentual = taxa,
            ValorLiquidoPrevisto = taxa is { } t ? p.Valor - Arredondar(p.Valor * t / 100m) : null,
            Observacao = dados.Observacao,
        }).ToList();

        return await GravarAsync(titulos, ct);
    }

    /// <summary>A taxa da bandeira para as parcelas; sem ela, a da bandeira "Qualquer"; sem nenhuma, não há taxa cadastrada.</summary>
    private static decimal? TaxaDe(MeioDePagamento meio, BandeiraDeCartao bandeira, int parcelas) =>
        (meio.Taxas.FirstOrDefault(t => t.Bandeira == bandeira && t.Parcelas == parcelas)
            ?? meio.Taxas.FirstOrDefault(t => t.Bandeira == BandeiraDeCartao.Qualquer && t.Parcelas == parcelas))?.TaxaPercentual;

    private static decimal Arredondar(decimal valor) => decimal.Round(valor, 2, MidpointRounding.AwayFromZero);
}
