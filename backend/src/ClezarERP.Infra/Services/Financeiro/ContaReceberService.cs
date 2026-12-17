using System.Linq.Expressions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Domain.Entities.Vendas;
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
        .Include(t => t.Cliente).Include(t => t.Revendedor).Include(t => t.Operadora).Include(t => t.CategoriaFinanceira).Include(t => t.MeioDePagamento)
        .Include(t => t.Substituicao).Include(t => t.SubstituicaoDeOrigem).Include(t => t.Baixas).ThenInclude(b => b.MeioDePagamento);

    protected override IQueryable<BaixaDeReceber> BaixasDo(Guid tituloId) =>
        Contexto.BaixasDeReceber.AsNoTracking().Include(b => b.ContaBancaria).Include(b => b.MeioDePagamento).Where(b => b.ContaReceberId == tituloId);

    protected override Guid TituloDaBaixa(BaixaDeReceber baixa) => baixa.ContaReceberId;

    protected override MapaDeListagem<ContaReceber> CriarMapa(DateOnly hoje) =>
        ComFiltrosDeTitulo(new MapaDeListagem<ContaReceber>(t => t.Id).Busca(t => t.Descricao, t => t.Cliente!.Nome, t => t.Revendedor!.Nome, t => t.Operadora!.Nome), hoje)
            .Ordenavel("pessoa", t => t.Cliente != null ? t.Cliente.Nome : t.Revendedor != null ? t.Revendedor.Nome : t.Operadora != null ? t.Operadora.Nome : "")
            .Ordenavel("pagador", t => t.Operadora != null ? t.Operadora.Nome : t.Cliente != null ? t.Cliente.Nome : t.Revendedor != null ? t.Revendedor.Nome : "")
            .FiltroIgual("operadoraId", t => t.OperadoraId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
            .FiltroIgual("clienteId", t => t.ClienteId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
            .FiltroIgual("revendedorId", t => t.RevendedorId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
            .Filtro("vendaId", DaVenda);

    /// <summary>Os títulos da venda e os que os substituíram (até duas trocas em sequência: a da operadora e uma renegociação).</summary>
    private Expression<Func<ContaReceber, bool>> DaVenda(string texto)
    {
        if (!Guid.TryParse(texto, out var id))
        {
            throw new ListagemInvalidaException("filtro.vendaId", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo.");
        }

        var daVenda = Contexto.ContasAReceber.Where(o => o.OrigemTipo == Venda.OrigemDosTitulos && o.OrigemId == id);
        var trocados = Contexto.ContasAReceber.Where(o => daVenda.Any(v => v.SubstituicaoId != null && v.SubstituicaoId == o.SubstituicaoDeOrigemId));
        return t => (t.OrigemTipo == Venda.OrigemDosTitulos && t.OrigemId == id)
            || (t.SubstituicaoDeOrigemId != null
                && (daVenda.Any(v => v.SubstituicaoId == t.SubstituicaoDeOrigemId) || trocados.Any(v => v.SubstituicaoId == t.SubstituicaoDeOrigemId)));
    }

    protected override ContaReceberDto Mapear(ContaReceber t, DateOnly hoje) => new(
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
        t.ClienteId,
        t.RevendedorId,
        t.OperadoraId,
        // De documento (venda, encomenda), sem cliente é consumidor final; lançado à mão para a operadora, a pessoa é ela.
        t.Cliente?.Nome ?? t.Revendedor?.Nome ?? (t.OrigemTipo is null ? t.Operadora?.Nome : null) ?? "Consumidor final",
        t.CategoriaFinanceiraId,
        t.CategoriaFinanceira?.Nome,
        t.MeioDePagamentoId,
        // Sem meio no lançamento, vale o da baixa mais recente.
        t.MeioDePagamento?.Nome ?? t.Baixas.Where(b => !b.Estornada).OrderByDescending(b => b.Data).Select(b => b.MeioDePagamento?.Nome).FirstOrDefault(n => n != null),
        t.Bandeira,
        t.ParcelasNoCartao,
        t.TaxaPercentual,
        t.ValorLiquidoPrevisto,
        t.OrigemTipo,
        t.OrigemId,
        t.Observacao,
        t.SubstituicaoId,
        t.Substituicao is null ? null : ReferenciaDaSubstituicao(t.Substituicao.Numero),
        t.SubstituicaoDeOrigemId,
        t.SubstituicaoDeOrigem is null ? null : ReferenciaDaSubstituicao(t.SubstituicaoDeOrigem.Numero),
        t.Operadora?.Nome ?? t.Cliente?.Nome ?? t.Revendedor?.Nome ?? "Consumidor final",
        t.Baixas.Where(b => !b.Estornada).Sum(b => b.Troco));

    private static string ReferenciaDaSubstituicao(long numero) => Referencia.Formatar(Domain.Numeracao.TipoDeNumeracao.Substituicao.PrefixoPadrao(), numero);

    protected override BaixaDto Mapear(BaixaDeReceber b) => new(
        b.Id, b.Data, b.Valor, b.Juros, b.Multa, b.Desconto, b.Taxa, b.ValorMovimentado, b.ContaBancariaId, b.ContaBancaria.Nome, b.MeioDePagamentoId, b.MeioDePagamento?.Nome, b.Observacao, b.EstornadaEm, b.MotivoDoEstorno, b.Troco);

    protected override (BaixaDeReceber? Baixa, string? Campo, string? Erro) NovaBaixa(ContaReceber titulo, BaixaRequest dados)
    {
        // Sem taxa informada, vale a copiada no título: a parte da taxa que cabe neste valor.
        var taxa = dados.Taxa ?? (titulo.TaxaPercentual is { } percentual ? Arredondar(dados.Valor * percentual / 100m) : 0m);
        var baixa = new BaixaDeReceber
        {
            ContaReceberId = titulo.Id,
            Troco = dados.Troco ?? 0m,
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

    public override Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> CriarAsync(ContaReceberRequest dados, CancellationToken ct) => CriarComOrigemAsync(dados, null, null, ct);

    public async Task<ResultadoDeTitulo<decimal>> AbaterDaOrigemAsync(string origemTipo, Guid origemId, decimal valor, CancellationToken ct)
    {
        var titulos = await Contexto.ContasAReceber
            .Where(t => t.OrigemTipo == origemTipo && t.OrigemId == origemId && (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial))
            .OrderByDescending(t => t.Vencimento).ThenByDescending(t => t.Numero)
            .ToListAsync(ct);

        var abatido = 0m;
        foreach (var titulo in titulos)
        {
            var parte = Math.Min(titulo.Saldo, valor - abatido);
            if (parte <= 0)
            {
                break;
            }

            titulo.ReduzirValor(parte);
            if (titulo.TaxaPercentual is { } taxa)
            {
                titulo.ValorLiquidoPrevisto = titulo.Valor - Arredondar(titulo.Valor * taxa / 100m);
            }

            abatido += parte;
        }

        try
        {
            await Contexto.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return ResultadoDeTitulo.Conflito<decimal>();
        }

        return ResultadoDeTitulo.Ok(abatido);
    }

    public Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> CriarDeOrigemAsync(ContaReceberRequest dados, string origemTipo, Guid origemId, CancellationToken ct) =>
        CriarComOrigemAsync(dados, origemTipo, origemId, ct);

    public Task<ResultadoDeTitulo<ContaReceberDto>> BaixarDaOrigemAsync(Guid id, BaixaRequest dados, CancellationToken ct) => BaixarComoAsync(id, dados, true, ct);

    public async Task<ResultadoDeTitulo<int>> CancelarDeOrigemAsync(string origemTipo, Guid origemId, DateOnly data, string motivo, CancellationToken ct)
    {
        var texto = motivo?.Trim() ?? "";
        if (texto.Length < 3)
        {
            return ResultadoDeTitulo.Invalido<int>("motivo", "Explique o motivo do cancelamento.");
        }

        var titulos = await Contexto.ContasAReceber.AsNoTracking()
            .Include(t => t.Baixas)
            .Where(t => t.OrigemTipo == origemTipo && t.OrigemId == origemId && t.Status != StatusDoTitulo.Cancelado)
            .ToListAsync(ct);

        // Baixa lançada depois (à mão ou pela conciliação) não é do documento: quem a fez precisa estorná-la antes.
        if (titulos.Any(t => t.Baixas.Any(b => !b.Estornada && !b.Automatica)))
        {
            return ResultadoDeTitulo.NaoPermitido<int>("Há parcela já recebida depois do lançamento. Estorne essas baixas antes de cancelar.");
        }

        foreach (var titulo in titulos.Where(t => t.Status != StatusDoTitulo.Substituido))
        {
            foreach (var baixa in titulo.Baixas.Where(b => !b.Estornada))
            {
                var estorno = await EstornarBaixaAsync(titulo.Id, baixa.Id, new EstornoRequest(texto, data), ct);
                if (!estorno.Sucesso)
                {
                    return estorno.Falha == FalhaDeTitulo.Conflito
                        ? ResultadoDeTitulo.Conflito<int>()
                        : ResultadoDeTitulo.NaoPermitido<int>(estorno.Mensagem ?? "Não foi possível estornar a baixa automática.");
                }
            }
        }

        var ids = titulos.Select(t => t.Id).ToList();
        var paraCancelar = await Contexto.ContasAReceber.Where(t => ids.Contains(t.Id)).ToListAsync(ct);
        foreach (var titulo in paraCancelar)
        {
            // O título trocado por outro (as parcelas do cliente na venda no cartão) acompanha o documento: sai junto com o que o substituiu.
            if (titulo.Status == StatusDoTitulo.Substituido)
            {
                titulo.CancelarSubstituido();
            }
            else
            {
                titulo.Cancelar();
            }
        }

        return await SalvarAsync(ct) ? ResultadoDeTitulo.Ok(paraCancelar.Count) : ResultadoDeTitulo.Conflito<int>();
    }

    public async Task<ResultadoDeTitulo<int>> TransferirOrigemAsync(string deTipo, Guid deId, string paraTipo, Guid paraId, IReadOnlyCollection<Guid>? soOsTitulos, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(paraTipo) || paraTipo.Length > 40)
        {
            return ResultadoDeTitulo.Invalido<int>("paraTipo", "Informe a nova origem.");
        }

        var titulos = await Contexto.ContasAReceber
            .Where(t => t.OrigemTipo == deTipo && t.OrigemId == deId && t.Status != StatusDoTitulo.Cancelado && (soOsTitulos == null || soOsTitulos.Contains(t.Id)))
            .ToListAsync(ct);
        foreach (var titulo in titulos)
        {
            titulo.OrigemTipo = paraTipo;
            titulo.OrigemId = paraId;
        }

        return await SalvarAsync(ct) ? ResultadoDeTitulo.Ok(titulos.Count) : ResultadoDeTitulo.Conflito<int>();
    }

    private async Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> CriarComOrigemAsync(ContaReceberRequest dados, string? origemTipo, Guid? origemId, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>> Falha(string campo, string erro) => ResultadoDeTitulo.Invalido<IReadOnlyList<ContaReceberDto>>(campo, erro);

        // À mão, é sempre de alguém (um dos dois). Um documento (a venda) pode não ter ninguém: consumidor final.
        if (dados.ClienteId is not null && dados.RevendedorId is not null || (origemTipo is null && dados.ClienteId is null && dados.RevendedorId is null))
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
        // Taxa repassada: o cliente paga o valor da venda mais a taxa, para a empresa receber o valor da venda inteiro (valor / (1 − taxa)).
        var repassar = dados.RepassarTaxaAoCliente && taxa is > 0 and < 100;
        var valorDoTitulo = repassar ? Arredondar(dados.Valor / (1m - taxa!.Value / 100m)) : dados.Valor;

        var umSoTitulo = ehCartao && meio!.Tipo == MetodoDePagamento.CartaoDeCredito && meio.Modo == ModoDeRecebimento.TudoJunto;

        // Com operadora cadastrada, o cliente continua devendo as parcelas que combinou, e elas são substituídas por um título só, devido pela operadora.
        if (umSoTitulo && meio!.OperadoraId is not null && dados.Parcelas > 1)
        {
            return await GravarSubstituidoPelaOperadoraAsync(dados, meio, vencimento, bandeira!.Value, taxa, valorDoTitulo, repassar, origemTipo, origemId, ct);
        }

        var parcelas = umSoTitulo ? [new ParcelaCalculada(1, vencimento, valorDoTitulo)] : Parcelamento.Mensais(valorDoTitulo, dados.Parcelas, vencimento);

        var titulos = parcelas.Select(p => new ContaReceber
        {
            ClienteId = dados.ClienteId,
            RevendedorId = dados.RevendedorId,
            // No cartão com operadora, quem paga é ela.
            OperadoraId = ehCartao ? meio!.OperadoraId : null,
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
            TaxaRepassadaAoCliente = repassar,
            ValorLiquidoPrevisto = taxa is { } t ? p.Valor - Arredondar(p.Valor * t / 100m) : null,
            OrigemTipo = origemTipo,
            OrigemId = origemId,
            Observacao = dados.Observacao,
        }).ToList();

        return await GravarAsync(titulos, ct);
    }

    /// <summary>
    /// A venda no cartão antecipada pela operadora: o cliente fica com as parcelas que combinou (já substituídas) e a operadora com um título só,
    /// com a taxa e o líquido. A substituição é automática e nasce junto, na mesma transação.
    /// </summary>
    private async Task<ResultadoDeTitulo<IReadOnlyList<ContaReceberDto>>> GravarSubstituidoPelaOperadoraAsync(
        ContaReceberRequest dados, MeioDePagamento meio, DateOnly vencimento, BandeiraDeCartao bandeira, decimal? taxa, decimal valorDoTitulo, bool repassar, string? origemTipo, Guid? origemId, CancellationToken ct)
    {
        await using var propria = Contexto.Database.CurrentTransaction is null ? await Contexto.Database.BeginTransactionAsync(ct) : null;

        var substituicao = new Substituicao
        {
            Numero = await Numeracao.ProximoNumeroAsync(Domain.Numeracao.TipoDeNumeracao.Substituicao, ct),
            Data = dados.Emissao,
            Automatica = true,
            ValorSubstituido = valorDoTitulo,
            ValorNovo = valorDoTitulo,
            Observacao = $"{meio.Nome} em {dados.Parcelas}x",
        };
        Contexto.Add(substituicao);

        var titulos = new List<ContaReceber>();
        foreach (var p in Parcelamento.Mensais(valorDoTitulo, dados.Parcelas, vencimento))
        {
            var doCliente = NovoTitulo(dados, origemTipo, origemId);
            doCliente.ClienteId = dados.ClienteId;
            doCliente.RevendedorId = dados.RevendedorId;
            doCliente.Parcela = p.Numero;
            doCliente.TotalDeParcelas = dados.Parcelas;
            doCliente.Vencimento = p.Vencimento;
            doCliente.Valor = p.Valor;
            doCliente.MeioDePagamentoId = meio.Id;
            doCliente.Bandeira = bandeira;
            doCliente.ParcelasNoCartao = dados.Parcelas;
            doCliente.Substituir();
            doCliente.SubstituicaoId = substituicao.Id;
            titulos.Add(doCliente);
        }

        var daOperadora = NovoTitulo(dados, origemTipo, origemId);
        daOperadora.ClienteId = dados.ClienteId;
        daOperadora.RevendedorId = dados.RevendedorId;
        daOperadora.OperadoraId = meio.OperadoraId;
        daOperadora.Vencimento = vencimento;
        daOperadora.Valor = valorDoTitulo;
        daOperadora.MeioDePagamentoId = meio.Id;
        daOperadora.Bandeira = bandeira;
        daOperadora.ParcelasNoCartao = dados.Parcelas;
        daOperadora.TaxaPercentual = taxa;
        daOperadora.TaxaRepassadaAoCliente = repassar;
        daOperadora.ValorLiquidoPrevisto = taxa is { } t ? valorDoTitulo - Arredondar(valorDoTitulo * t / 100m) : null;
        daOperadora.SubstituicaoDeOrigemId = substituicao.Id;
        titulos.Add(daOperadora);

        var gravados = await GravarAsync(titulos, ct);
        if (propria is not null)
        {
            await propria.CommitAsync(ct);
        }

        return gravados;
    }

    private static ContaReceber NovoTitulo(ContaReceberRequest dados, string? origemTipo, Guid? origemId) => new()
    {
        Descricao = dados.Descricao.Trim(),
        CategoriaFinanceiraId = dados.CategoriaFinanceiraId,
        OrigemTipo = origemTipo,
        OrigemId = origemId,
        Observacao = dados.Observacao,
    };

    /// <inheritdoc />
    public async Task<ResultadoDeTitulo<SubstituicaoDto>> SubstituirAsync(SubstituicaoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDeTitulo<SubstituicaoDto> Falha(string campo, string erro) => ResultadoDeTitulo.Invalido<SubstituicaoDto>(campo, erro);

        var ids = dados.TitulosIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return Falha("titulosIds", "Escolha os títulos que serão substituídos.");
        }

        if (dados.Novos.Count == 0)
        {
            return Falha("novos", "Informe os títulos que entram no lugar.");
        }

        if (dados.Novos.Any(n => n.Valor <= 0 || n.Valor != Arredondar(n.Valor)))
        {
            return Falha("novos", "Todo título novo precisa de valor maior que zero, em reais e centavos.");
        }

        var antigos = await Contexto.ContasAReceber.Where(t => ids.Contains(t.Id)).ToListAsync(ct);
        if (antigos.Count != ids.Count)
        {
            return Falha("titulosIds", "Algum título não foi encontrado.");
        }

        if (antigos.Any(t => !t.PodeSubstituir))
        {
            return ResultadoDeTitulo.NaoPermitido<SubstituicaoDto>("Só se substitui título aberto ou parcial.");
        }

        // Os da operadora podem ser de compras de clientes diferentes: quem paga é um só.
        if (antigos.Select(t => t.OperadoraId is { } o ? (Cliente: (Guid?)null, Revendedor: (Guid?)null, Operadora: (Guid?)o) : (Cliente: t.ClienteId, Revendedor: t.RevendedorId, Operadora: (Guid?)null)).Distinct().Count() > 1)
        {
            return ResultadoDeTitulo.NaoPermitido<SubstituicaoDto>("Os títulos substituídos precisam ser da mesma pessoa.");
        }

        Guid? operadoraNova = null;
        if (dados.OperadoraId is { } operadoraId)
        {
            if (!await Contexto.Operadoras.AnyAsync(o => o.Id == operadoraId && o.Ativo, ct))
            {
                return Falha("operadoraId", "A operadora não foi encontrada ou está desativada.");
            }

            operadoraNova = operadoraId;
        }

        var saldo = antigos.Sum(t => t.Saldo);
        var valorNovo = dados.Novos.Sum(n => n.Valor);
        var primeiro = antigos[0];
        var mesmaOrigem = antigos.Select(t => (t.OrigemTipo, t.OrigemId)).Distinct().Count() == 1;
        var mesmoComprador = antigos.Select(t => (t.ClienteId, t.RevendedorId)).Distinct().Count() == 1;
        var mesmaCategoria = antigos.Select(t => t.CategoriaFinanceiraId).Distinct().Count() == 1;

        await using var transacao = Contexto.Database.CurrentTransaction is null ? await Contexto.Database.BeginTransactionAsync(ct) : null;
        var substituicao = new Substituicao
        {
            Numero = await Numeracao.ProximoNumeroAsync(Domain.Numeracao.TipoDeNumeracao.Substituicao, ct),
            Data = dados.Data,
            Automatica = false,
            ValorSubstituido = saldo,
            ValorNovo = valorNovo,
            Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim(),
        };
        Contexto.Add(substituicao);
        foreach (var titulo in antigos)
        {
            if (titulo.Status == StatusDoTitulo.Parcial)
            {
                await SepararORecebidoAsync(titulo, substituicao.Id, ct);
            }

            titulo.Substituir();
            titulo.SubstituicaoId = substituicao.Id;
        }

        if (!await SalvarAsync(ct))
        {
            return ResultadoDeTitulo.Conflito<SubstituicaoDto>();
        }

        var referencia = ReferenciaDaSubstituicao(substituicao.Numero);
        // Quem substitui títulos de uma venda continua citando a venda: é por ela que a busca os acha ("Rastrear títulos").
        var citadas = antigos.Select(t => t.Descricao.Split(" · ")[^1]).Distinct().ToList();
        var descricaoPadrao = mesmaOrigem && primeiro.OrigemTipo == Venda.OrigemDosTitulos && citadas.Count == 1
            ? $"Substituição {referencia} · {citadas[0]}"
            : $"Substituição {referencia}";
        var novos = dados.Novos.Select((n, i) => new ContaReceber
        {
            // De quem foi a compra continua no título quando é uma pessoa só.
            ClienteId = mesmoComprador ? primeiro.ClienteId : null,
            RevendedorId = mesmoComprador ? primeiro.RevendedorId : null,
            OperadoraId = operadoraNova ?? primeiro.OperadoraId,
            Descricao = string.IsNullOrWhiteSpace(n.Descricao) ? descricaoPadrao : n.Descricao.Trim(),
            Parcela = i + 1,
            TotalDeParcelas = dados.Novos.Count,
            Vencimento = n.Vencimento,
            Valor = n.Valor,
            CategoriaFinanceiraId = mesmaCategoria ? primeiro.CategoriaFinanceiraId : null,
            OrigemTipo = mesmaOrigem ? primeiro.OrigemTipo : null,
            OrigemId = mesmaOrigem ? primeiro.OrigemId : null,
            SubstituicaoDeOrigemId = substituicao.Id,
        }).ToList();

        var gravados = await GravarAsync(novos, ct);
        if (!gravados.Sucesso)
        {
            return ResultadoDeTitulo.Conflito<SubstituicaoDto>();
        }

        if (transacao is not null)
        {
            await transacao.CommitAsync(ct);
        }

        var hoje = Hoje;
        var trocados = await ParaLeitura.Where(t => ids.Contains(t.Id)).OrderBy(t => t.Numero).ToListAsync(ct);
        return ResultadoDeTitulo.Ok(new SubstituicaoDto(
            substituicao.Id,
            substituicao.Numero,
            referencia,
            substituicao.Data,
            substituicao.Automatica,
            substituicao.ValorSubstituido,
            substituicao.ValorNovo,
            substituicao.Diferenca,
            substituicao.Observacao,
            [.. trocados.Select(t => Mapear(t, hoje))],
            gravados.Valor!));
    }

    /// <summary>
    /// O que o título parcial já recebeu vira um título quitado, com as baixas (o extrato e a conciliação seguem apontando para elas). O
    /// original fica só com o saldo, que é o que a substituição troca.
    /// </summary>
    private async Task SepararORecebidoAsync(ContaReceber titulo, Guid substituicaoId, CancellationToken ct)
    {
        var baixas = await Contexto.BaixasDeReceber.Where(b => b.ContaReceberId == titulo.Id && b.EstornadaEm == null).ToListAsync(ct);
        var recebido = titulo.SepararBaixado();
        // Entra na mesma gravação da substituição: as baixas só podem apontar para um título que está indo junto.
        var quitado = new ContaReceber
        {
            Numero = await Numeracao.ProximoNumeroAsync(TipoDeNumeracao, ct),
            ClienteId = titulo.ClienteId,
            RevendedorId = titulo.RevendedorId,
            OperadoraId = titulo.OperadoraId,
            Descricao = titulo.Descricao,
            Parcela = titulo.Parcela,
            TotalDeParcelas = titulo.TotalDeParcelas,
            Vencimento = titulo.Vencimento,
            Valor = recebido,
            CategoriaFinanceiraId = titulo.CategoriaFinanceiraId,
            MeioDePagamentoId = titulo.MeioDePagamentoId,
            Bandeira = titulo.Bandeira,
            ParcelasNoCartao = titulo.ParcelasNoCartao,
            TaxaPercentual = titulo.TaxaPercentual,
            TaxaRepassadaAoCliente = titulo.TaxaRepassadaAoCliente,
            ValorLiquidoPrevisto = Liquido(recebido, titulo.TaxaPercentual),
            OrigemTipo = titulo.OrigemTipo,
            OrigemId = titulo.OrigemId,
            Observacao = titulo.Observacao,
            SubstituicaoDeOrigemId = substituicaoId,
        };
        titulo.ValorLiquidoPrevisto = Liquido(titulo.Valor, titulo.TaxaPercentual);
        quitado.AbaterSaldo(recebido);
        foreach (var baixa in baixas)
        {
            baixa.ContaReceberId = quitado.Id;
            quitado.Baixas.Add(baixa);
        }

        Contexto.Add(quitado);
    }

    private static decimal? Liquido(decimal valor, decimal? taxa) => taxa is { } t ? valor - Arredondar(valor * t / 100m) : null;

    /// <inheritdoc />
    public async Task<IReadOnlyList<ContaReceberDto>> RastrearDaOrigemAsync(string origemTipo, Guid origemId, CancellationToken ct)
    {
        var titulos = await ParaLeitura.Where(t => t.OrigemTipo == origemTipo && t.OrigemId == origemId).ToListAsync(ct);

        // Uma troca que juntou documentos diferentes não tem origem: o fio é a substituição, seguida até o fim.
        var vistos = titulos.Select(t => t.Id).ToHashSet();
        var trocas = titulos.Where(t => t.SubstituicaoId != null).Select(t => t.SubstituicaoId!.Value).ToHashSet();
        while (trocas.Count > 0)
        {
            var seguintes = await ParaLeitura.Where(t => t.SubstituicaoDeOrigemId != null && trocas.Contains(t.SubstituicaoDeOrigemId.Value) && !vistos.Contains(t.Id)).ToListAsync(ct);
            titulos.AddRange(seguintes);
            vistos.UnionWith(seguintes.Select(t => t.Id));
            trocas = [.. seguintes.Where(t => t.SubstituicaoId != null).Select(t => t.SubstituicaoId!.Value)];
        }

        var hoje = Hoje;
        return [.. titulos.OrderBy(t => t.Numero).Select(t => Mapear(t, hoje))];
    }

    /// <summary>A taxa da bandeira para as parcelas; sem ela, a da bandeira "Qualquer"; sem nenhuma, não há taxa cadastrada.</summary>
    private static decimal? TaxaDe(MeioDePagamento meio, BandeiraDeCartao bandeira, int parcelas) =>
        (meio.Taxas.FirstOrDefault(t => t.Bandeira == bandeira && t.Parcelas == parcelas)
            ?? meio.Taxas.FirstOrDefault(t => t.Bandeira == BandeiraDeCartao.Qualquer && t.Parcelas == parcelas))?.TaxaPercentual;

    private static decimal Arredondar(decimal valor) => decimal.Round(valor, 2, MidpointRounding.AwayFromZero);
}
