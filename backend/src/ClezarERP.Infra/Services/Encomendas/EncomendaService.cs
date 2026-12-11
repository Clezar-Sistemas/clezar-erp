using System.Linq.Expressions;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Financeiro;
using ClezarERP.Infra.Services.Vendas;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>
/// Pedido, produção, entrega e cancelamento das encomendas. O pedido grava o número e o sinal (recebido na hora se dinheiro ou PIX); a
/// produção só soma o fabricado; a entrega é uma venda do cliente (peças de uma ou mais encomendas dele, mais as do estoque, se houver) e
/// passa para ela os recebíveis das encomendas. Cada operação sai numa transação só: se qualquer parte é recusada, nada é gravado.
/// </summary>
public sealed class EncomendaService(
    ClezarDbContext db,
    INumeracao numeracao,
    IMovimentadorDeEstoque estoque,
    IContaReceberService receber,
    IRegistradorDeVendaDeDocumento vendas,
    IConfiguracaoDeVendasService configuracao,
    IReservasDeEstoque reservas,
    IArmazenamentoDeImagens armazenamento,
    TimeProvider relogio) : IEncomendaService
{
    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    private static MapaDeListagem<Encomenda> CriarMapa(DateOnly hoje, DateOnly limiteDoAlerta) => new MapaDeListagem<Encomenda>(e => e.Id)
        .Busca(e => e.Cliente.Nome)
        .Ordenavel("previsao", e => e.PrevisaoDeEntrega, padrao: true)
        .Ordenavel("numero", e => e.Numero)
        .Ordenavel("pedido", e => e.DataDoPedido)
        .Ordenavel("cliente", e => e.Cliente.Nome)
        .Ordenavel("status", e => e.Status)
        .FiltroIgual("status", e => e.Status, texto => (Enum.TryParse<StatusDaEncomenda>(texto, true, out var status), status))
        .FiltroIgual("clienteId", e => e.ClienteId, texto => (Guid.TryParse(texto, out var id), id))
        .Filtro("prazo", texto => texto.Trim().ToLowerInvariant() switch
        {
            "atrasada" => e => (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega < hoje,
            "proxima" => e => (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega >= hoje && e.PrevisaoDeEntrega <= limiteDoAlerta,
            _ => throw new ListagemInvalidaException("filtro.prazo", "O prazo é 'atrasada' ou 'proxima'."),
        })
        .Filtro("previsao", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("previsao", texto);
            return e => (de == null || e.PrevisaoDeEntrega >= de) && (ate == null || e.PrevisaoDeEntrega <= ate);
        });

    public async Task<PaginaDeResultado<EncomendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Encomendas.AsNoTracking(), parametros, TipoDeNumeracao.Encomenda, ct);
        var pagina = await origem.ListarAsync(
            CriarMapa(hoje, limite),
            ajustados,
            Resumo(hoje, limite),
            ct);

        return new PaginaDeResultado<EncomendaResumoDto>([.. pagina.Itens.Select(e => e with { Referencia = Referenciar(e.Numero) })], pagina.Total);
    }

    public async Task<IReadOnlyList<EncomendaResumoDto>> EmAndamentoDoClienteAsync(Guid clienteId, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var encomendas = await db.Encomendas.AsNoTracking()
            .Where(e => e.ClienteId == clienteId
                && (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta))
            .OrderBy(e => e.PrevisaoDeEntrega)
            .Take(20)
            .Select(Resumo(hoje, limite))
            .ToListAsync(ct);

        return [.. encomendas.Select(e => e with { Referencia = Referenciar(e.Numero) })];
    }

    private static Expression<Func<Encomenda, EncomendaResumoDto>> Resumo(DateOnly hoje, DateOnly limite) =>
        e => new EncomendaResumoDto(
            e.Id,
            e.Numero,
            "",
            e.DataDoPedido,
            e.PrevisaoDeEntrega,
            e.ClienteId,
            e.Cliente.Nome,
            e.Status,
            (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega < hoje ? SituacaoDoPrazo.Atrasada
                : (e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta) && e.PrevisaoDeEntrega <= limite ? SituacaoDoPrazo.Proxima
                : SituacaoDoPrazo.NoPrazo,
            e.Itens.Sum(i => i.Solicitada),
            e.Itens.Sum(i => i.Fabricada),
            e.Itens.Sum(i => i.Entregue),
            e.Itens.Sum(i => i.Solicitada * i.PrecoUnitario),
            e.ProducaoIniciadaEm,
            e.HoraDeEntrega);

    public async Task<TotaisDeEncomendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var limite = hoje.AddDays((await configuracao.ObterAsync(ct)).DiasDeAlertaDeEncomenda);
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Encomendas.AsNoTracking(), parametros, TipoDeNumeracao.Encomenda, ct);
        var emAndamento = origem.Filtrar(CriarMapa(hoje, limite), ajustados).Where(e => e.Status == StatusDaEncomenda.Aberta || e.Status == StatusDaEncomenda.EmProducao || e.Status == StatusDaEncomenda.Pronta);

        return new TotaisDeEncomendasDto(
            await emAndamento.CountAsync(ct),
            await emAndamento.CountAsync(e => e.PrevisaoDeEntrega < hoje, ct),
            await emAndamento.CountAsync(e => e.PrevisaoDeEntrega >= hoje && e.PrevisaoDeEntrega <= limite, ct),
            await emAndamento.SumAsync(e => (int?)e.Itens.Sum(i => i.Solicitada - i.Entregue), ct) ?? 0,
            await emAndamento.SumAsync(e => (decimal?)e.Itens.Sum(i => (i.Solicitada - i.Entregue) * i.PrecoUnitario), ct) ?? 0m);
    }

    public async Task<ResultadoDeEncomenda<EncomendaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var encomenda = await db.Encomendas.AsNoTracking()
            .Include(e => e.Cliente)
            .Include(e => e.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Produto)
            .Include(e => e.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Tamanho)
            .AsSplitQuery()
            .FirstOrDefaultAsync(e => e.Id == id, ct);
        if (encomenda is null)
        {
            return ResultadoDeEncomenda.NaoEncontrado<EncomendaDto>();
        }

        var titulos = await db.ContasAReceber.AsNoTracking().Include(t => t.MeioDePagamento)
            .Where(t => t.OrigemTipo == Encomenda.OrigemDosTitulos && t.OrigemId == id)
            .OrderBy(t => t.Numero)
            .ToListAsync(ct);
        var itemIds = encomenda.Itens.Select(i => i.Id).ToList();
        var entregas = await db.ItensDeVenda.AsNoTracking()
            .Where(i => i.Origem == OrigemDoItem.Encomenda && i.OrigemItemId != null && itemIds.Contains(i.OrigemItemId.Value))
            .GroupBy(i => new { i.VendaId, i.Venda.Numero, i.Venda.Data, i.Venda.Status })
            .Select(g => new { g.Key.VendaId, g.Key.Numero, g.Key.Data, g.Key.Status, Pecas = g.Sum(i => i.Quantidade) })
            .ToListAsync(ct);

        var fotos = await FotosPrincipais.DosProdutosAsync(db, armazenamento, encomenda.Itens.Where(i => i.Sku != null).Select(i => i.Sku!.ProdutoId), ct);

        var config = await configuracao.ObterAsync(ct);
        var hoje = Hoje;
        var limite = hoje.AddDays(config.DiasDeAlertaDeEncomenda);
        var referencia = Referenciar(encomenda.Numero);
        var modelo = encomenda.Status == StatusDaEncomenda.Pronta ? config.MensagemDeEncomendaConcluida : config.MensagemDeEncomendaParcial;

        return ResultadoDeEncomenda.Ok(new EncomendaDto(
            encomenda.Id,
            encomenda.Numero,
            referencia,
            encomenda.DataDoPedido,
            encomenda.PrevisaoDeEntrega,
            encomenda.ClienteId,
            encomenda.Cliente.Nome,
            encomenda.Cliente.Telefone,
            encomenda.Status,
            Prazo(encomenda.Status, encomenda.PrevisaoDeEntrega, hoje, limite),
            encomenda.Observacao,
            encomenda.ProducaoIniciadaEm,
            encomenda.CanceladaEm,
            encomenda.MotivoDoCancelamento,
            encomenda.Total,
            titulos.Where(t => t.Status != StatusDoTitulo.Cancelado).Sum(t => t.ValorBaixado),
            [.. encomenda.Itens.OrderBy(i => i.Ordem).Select(i => new ItemDeEncomendaDto(i.Id, i.Ordem, i.SkuId, i.Sku?.ProdutoId, i.Sku?.Produto.Referencia ?? ItemDeVenda.ReferenciaSobMedida, i.Sku?.Produto.Nome ?? i.Descricao!, i.Sku?.Tamanho.Nome ?? i.TamanhoLivre ?? "—", i.Solicitada, i.Fabricada, i.Entregue, i.Disponivel, i.PrecoUnitario, i.Total, i.DoEstoque, i.Observacao, i.Sku is null ? null : fotos.GetValueOrDefault(i.Sku.ProdutoId)))],
            [.. titulos.Where(t => t.Status != StatusDoTitulo.Substituido).Select(t => new RecebivelDaEncomendaDto(t.Id, Referencia.DaParcela(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas), t.MeioDePagamento?.Nome, t.Parcela, t.TotalDeParcelas, t.Vencimento, t.Valor, t.ValorBaixado, t.Status.ToString(), t.OrigemTipo ?? ""))],
            [.. entregas.OrderBy(v => v.Data).ThenBy(v => v.Numero).Select(v => new EntregaDaEncomendaDto(v.VendaId, Referencia.Formatar(TipoDeNumeracao.Venda.PrefixoPadrao(), v.Numero), v.Data, v.Pecas, v.Status == StatusDaVenda.Cancelada))],
            (modelo ?? "").Replace("{cliente}", encomenda.Cliente.Nome, StringComparison.Ordinal).Replace("{referencia}", referencia, StringComparison.Ordinal),
            encomenda.Version,
            encomenda.HoraDeEntrega));
    }

    public async Task<ResultadoDeEncomenda<EncomendaDto>> RegistrarAsync(EncomendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidarPedido(dados, Hoje) is { } invalido)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>(invalido.Campo, invalido.Mensagem);
        }

        if (!await db.Clientes.AnyAsync(c => c.Id == dados.ClienteId && c.Ativo, ct))
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("clienteId", "O cliente não foi encontrado ou está desativado.");
        }

        var skuIds = dados.Itens.Where(i => i.SkuId is not null).Select(i => i.SkuId!.Value).Distinct().ToList();
        var skus = await db.Skus.AsNoTracking().Include(s => s.Produto).Where(s => skuIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skus.Count != skuIds.Count)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", "Há produto ou tamanho que não existe.");
        }

        if (skus.Values.FirstOrDefault(s => !s.Produto.Ativo) is { } desativado)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", $"O produto {desativado.Produto.Referencia} está desativado.");
        }

        var meioIds = dados.Pagamentos.Select(p => p.MeioDePagamentoId).Distinct().ToList();
        var meios = await db.MeiosDePagamento.AsNoTracking().Where(m => meioIds.Contains(m.Id)).ToDictionaryAsync(m => m.Id, ct);
        if (RecebimentoDoDocumento.ConferirMeios(dados.Pagamentos, meios) is { } meioInvalido)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>(meioInvalido.Campo, meioInvalido.Mensagem);
        }

        var encomenda = new Encomenda { ClienteId = dados.ClienteId, DataDoPedido = dados.DataDoPedido, PrevisaoDeEntrega = dados.PrevisaoDeEntrega, HoraDeEntrega = dados.HoraDeEntrega, Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim() };
        var ordem = 1;
        foreach (var item in dados.Itens.GroupBy(ChaveDoItem.De))
        {
            var primeiro = item.First();
            var chave = item.Key;
            var quantidade = item.Sum(i => i.Quantidade);
            encomenda.Itens.Add(new ItemDeEncomenda
            {
                EncomendaId = encomenda.Id,
                Ordem = ordem++,
                SkuId = chave.SkuId,
                Descricao = chave.Descricao,
                TamanhoLivre = chave.Tamanho,
                Observacao = ChaveDoItem.Observacoes(item),
                Solicitada = quantidade,
                Fabricada = chave.DoEstoque ? quantidade : 0,
                DoEstoque = chave.DoEstoque,
                PrecoUnitario = primeiro.PrecoUnitario ?? skus[chave.SkuId!.Value].PrecoVarejoEfetivo,
            });
        }

        encomenda.Reavaliar();

        var total = encomenda.Total;
        var pago = dados.Pagamentos.Sum(p => p.Valor);
        if (total <= 0)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", "O total da encomenda precisa ser maior que zero.");
        }

        if (pago > total)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("pagamentos", $"Os pagamentos somam R$ {pago:0.00} e passam do valor da encomenda, R$ {total:0.00}.");
        }

        // Sem Commit, sair daqui desfaz tudo: o número, o sinal e a encomenda.
        await using var transacao = db.Database.CurrentTransaction is null ? await db.Database.BeginTransactionAsync(ct) : null;
        if (await ConferirSePodeSepararAsync(encomenda, ct) is { } semPeca)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(semPeca);
        }

        encomenda.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Encomenda, ct);
        var descricao = $"Encomenda {Referenciar(encomenda.Numero)}";

        for (var i = 0; i < dados.Pagamentos.Count; i++)
        {
            var recusa = await RecebimentoDoDocumento.ReceberAsync(receber, dados.Pagamentos[i], i, meios[dados.Pagamentos[i].MeioDePagamentoId], dados.ClienteId, null, descricao, dados.DataDoPedido, encomenda.Observacao, Encomenda.OrigemDosTitulos, encomenda.Id, ct);
            if (recusa is not null)
            {
                return Recusar<EncomendaDto>(recusa);
            }
        }

        if (pago < total)
        {
            var restante = await receber.CriarDeOrigemAsync(
                new ContaReceberRequest(dados.ClienteId, null, descricao, total - pago, 1, dados.DataDoPedido, dados.VencimentoDoRestante ?? dados.PrevisaoDeEntrega, null, null, null, encomenda.Observacao),
                Encomenda.OrigemDosTitulos,
                encomenda.Id,
                ct);
            if (!restante.Sucesso)
            {
                return restante.Falha == FalhaDeTitulo.Invalido
                    ? ResultadoDeEncomenda.Invalido<EncomendaDto>("vencimentoDoRestante", restante.Mensagem!)
                    : ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(restante.Mensagem ?? "A conta a receber do restante não pôde ser gerada.");
            }
        }

        db.Encomendas.Add(encomenda);
        await db.SaveChangesAsync(ct);
        if (transacao is not null)
        {
            await transacao.CommitAsync(ct);
        }

        db.ChangeTracker.Clear();

        return await ObterAsync(encomenda.Id, ct);
    }

    public Task<ResultadoDeEncomenda<EncomendaDto>> IniciarProducaoAsync(Guid id, CancellationToken ct) =>
        MarcarProducaoAsync(id, e => e.IniciarProducao(Hoje), ct);

    public Task<ResultadoDeEncomenda<EncomendaDto>> DesfazerProducaoAsync(Guid id, CancellationToken ct) =>
        MarcarProducaoAsync(id, e => e.DesfazerInicioDaProducao(), ct);

    private async Task<ResultadoDeEncomenda<EncomendaDto>> MarcarProducaoAsync(Guid id, Action<Encomenda> marcar, CancellationToken ct)
    {
        var encomenda = await db.Encomendas.Include(e => e.Itens).FirstOrDefaultAsync(e => e.Id == id, ct);
        if (encomenda is null)
        {
            return ResultadoDeEncomenda.NaoEncontrado<EncomendaDto>();
        }

        try
        {
            marcar(encomenda);
            await db.SaveChangesAsync(ct);
        }
        catch (InvalidOperationException ex)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(ex.Message);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeEncomenda.Conflito<EncomendaDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    public async Task<ResultadoDeEncomenda<EncomendaDto>> RegistrarProducaoAsync(Guid id, ProducaoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.Itens is not { Count: > 0 } || dados.Itens.Select(i => i.ItemDeEncomendaId).Distinct().Count() != dados.Itens.Count || dados.Itens.Any(i => i.Quantidade == 0))
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", "Informe o que foi fabricado em cada item, sem repetir item nem usar zero.");
        }

        var encomenda = await db.Encomendas.Include(e => e.Itens).FirstOrDefaultAsync(e => e.Id == id, ct);
        if (encomenda is null)
        {
            return ResultadoDeEncomenda.NaoEncontrado<EncomendaDto>();
        }

        if (encomenda.Status is StatusDaEncomenda.Cancelada or StatusDaEncomenda.Entregue)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(encomenda.Status == StatusDaEncomenda.Cancelada ? "A encomenda está cancelada." : "A encomenda já foi toda entregue.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var pedido = dados.Itens[i];
            var item = encomenda.Itens.FirstOrDefault(x => x.Id == pedido.ItemDeEncomendaId);
            if (item is null)
            {
                return ResultadoDeEncomenda.Invalido<EncomendaDto>($"itens[{i}].itemDeEncomendaId", "O item não é desta encomenda.");
            }

            if (item.DoEstoque)
            {
                return ResultadoDeEncomenda.Invalido<EncomendaDto>($"itens[{i}].itemDeEncomendaId", "Este item é do estoque: não passa por produção.");
            }

            var novo = item.Fabricada + pedido.Quantidade;
            if (novo > item.Solicitada)
            {
                return ResultadoDeEncomenda.Invalido<EncomendaDto>($"itens[{i}].quantidade", $"Passa do que foi pedido: faltam fabricar {item.Solicitada - item.Fabricada}.");
            }

            if (novo < item.Entregue)
            {
                return ResultadoDeEncomenda.Invalido<EncomendaDto>($"itens[{i}].quantidade", $"Não dá para tirar tanto: {item.Entregue} já foram entregues.");
            }

            item.Fabricada = novo;
        }

        encomenda.Reavaliar();
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeEncomenda.Conflito<EncomendaDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    public async Task<ResultadoDeEncomenda<ResultadoDaEntregaDto>> EntregarAsync(EntregaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidarEntrega(dados, Hoje) is { } invalida)
        {
            return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>(invalida.Campo, invalida.Mensagem);
        }

        var itemIds = dados.Itens.Select(i => i.ItemDeEncomendaId).ToList();
        var itens = await db.ItensDeEncomenda.AsNoTracking().Include(i => i.Encomenda).Where(i => itemIds.Contains(i.Id)).ToDictionaryAsync(i => i.Id, ct);
        if (itens.Count != itemIds.Count)
        {
            return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>("itens", "Há item que não é de nenhuma encomenda.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var pedido = dados.Itens[i];
            var item = itens[pedido.ItemDeEncomendaId];
            // A entrega pode levar encomendas de clientes diferentes (um cliente retira as dele e as de outro): a venda é de quem retira
            // (ClienteId) e o que cada um já pagou de sinal passa junto, sem ser cobrado de novo.
            if (item.Encomenda.Status is StatusDaEncomenda.Cancelada or StatusDaEncomenda.Entregue)
            {
                return ResultadoDeEncomenda.NaoPermitido<ResultadoDaEntregaDto>($"A encomenda {Referenciar(item.Encomenda.Numero)} está {(item.Encomenda.Status == StatusDaEncomenda.Cancelada ? "cancelada" : "toda entregue")}.");
            }

            if (pedido.Quantidade > item.Disponivel)
            {
                return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>($"itens[{i}].quantidade", $"Só há {item.Disponivel} pronta(s) e ainda não entregue(s).");
            }
        }

        if (!await db.Clientes.AnyAsync(c => c.Id == dados.ClienteId && c.Ativo, ct))
        {
            return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>("clienteId", "O cliente não foi encontrado ou está desativado.");
        }

        var skusDoEstoque = await db.Skus.AsNoTracking().Include(s => s.Produto).Where(s => dados.ItensDeEstoque.Select(i => i.SkuId).Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skusDoEstoque.Count != dados.ItensDeEstoque.Select(i => i.SkuId).Distinct().Count())
        {
            return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>("itensDeEstoque", "Há produto ou tamanho que não existe.");
        }

        var itensDaVenda = new List<ItemDeVendaDeDocumento>();
        itensDaVenda.AddRange(dados.Itens.Select(p => new ItemDeVendaDeDocumento(itens[p.ItemDeEncomendaId].SkuId, p.Quantidade, itens[p.ItemDeEncomendaId].PrecoUnitario, 0m, OrigemDoItem.Encomenda, p.ItemDeEncomendaId, itens[p.ItemDeEncomendaId].Descricao, itens[p.ItemDeEncomendaId].TamanhoLivre)));
        itensDaVenda.AddRange(dados.ItensDeEstoque.Select(e => new ItemDeVendaDeDocumento(e.SkuId, e.Quantidade, e.PrecoUnitario ?? skusDoEstoque[e.SkuId].PrecoVarejoEfetivo, e.Desconto, OrigemDoItem.Estoque, null)));

        var total = itensDaVenda.Sum(i => decimal.Round(i.Quantidade * i.PrecoUnitario!.Value, 2, MidpointRounding.AwayFromZero) - i.Desconto) - dados.Desconto;
        if (total <= 0)
        {
            return ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>("itens", "O total da entrega precisa ser maior que zero.");
        }

        // Os recebíveis das encomendas passam para a venda, uma encomenda inteira por vez e só enquanto cabem no total: o que não cabe fica
        // na encomenda para a próxima entrega.
        var encomendaIds = itens.Values.Select(i => i.EncomendaId).Distinct().ToList();
        var titulos = await db.ContasAReceber.AsNoTracking()
            .Where(t => t.OrigemTipo == Encomenda.OrigemDosTitulos && encomendaIds.Contains(t.OrigemId!.Value) && t.Status != StatusDoTitulo.Cancelado)
            .ToListAsync(ct);
        var aTransferir = new List<(Guid EncomendaId, List<Guid> Titulos)>();
        var jaCoberto = 0m;
        foreach (var encomendaId in encomendaIds.OrderBy(id => itens.Values.First(i => i.EncomendaId == id).Encomenda.DataDoPedido).ThenBy(id => itens.Values.First(i => i.EncomendaId == id).Encomenda.Numero))
        {
            var daEncomenda = titulos.Where(t => t.OrigemId == encomendaId).ToList();
            // O título trocado pela operadora não soma de novo: vale o que o substituiu.
            var soma = daEncomenda.Where(t => t.Status != StatusDoTitulo.Substituido).Sum(t => t.Valor);
            if (daEncomenda.Count > 0 && jaCoberto + soma <= total)
            {
                aTransferir.Add((encomendaId, [.. daEncomenda.Select(t => t.Id)]));
                jaCoberto += soma;
            }
        }

        await using var transacao = await db.Database.BeginTransactionAsync(ct);

        // A venda vem primeiro: gerar as contas limpa o rastreamento do contexto, e as encomendas só são lidas de novo depois dela.
        var venda = await vendas.RegistrarAsync(
            new VendaDeDocumento(dados.ClienteId, null, dados.Data, OrigemDaVenda.Encomenda, TipoDePreco.Varejo, itensDaVenda, dados.Desconto, dados.Pagamentos, dados.VencimentoDoRestante, dados.Observacao, jaCoberto),
            ct);
        if (!venda.Sucesso)
        {
            return venda.Falha switch
            {
                FalhaDeVenda.Invalido => ResultadoDeEncomenda.Invalido<ResultadoDaEntregaDto>(venda.Campo!, venda.Mensagem!),
                FalhaDeVenda.Conflito => ResultadoDeEncomenda.Conflito<ResultadoDaEntregaDto>(),
                _ => ResultadoDeEncomenda.NaoPermitido<ResultadoDaEntregaDto>(venda.Mensagem ?? "A venda da entrega não pôde ser registrada."),
            };
        }

        foreach (var (encomendaId, ids) in aTransferir)
        {
            var transferido = await receber.TransferirOrigemAsync(Encomenda.OrigemDosTitulos, encomendaId, Venda.OrigemDosTitulos, venda.Valor!.Id, ids, ct);
            if (!transferido.Sucesso)
            {
                return transferido.Falha == FalhaDeTitulo.Conflito
                    ? ResultadoDeEncomenda.Conflito<ResultadoDaEntregaDto>()
                    : ResultadoDeEncomenda.NaoPermitido<ResultadoDaEntregaDto>(transferido.Mensagem ?? "Os recebíveis da encomenda não puderam passar para a venda.");
            }
        }

        // As peças separadas saem do estoque agora, na venda. Vêm depois das avulsas, que não podem levar o que está separado.
        if (await TirarSeparadasAsync([.. dados.Itens.Where(p => itens[p.ItemDeEncomendaId].DoEstoque).Select(p => new MovimentoDeSku(itens[p.ItemDeEncomendaId].SkuId!.Value, TipoDeMovimentacao.Saida, p.Quantidade))], venda.Valor!, ct) is { } semSaida)
        {
            return semSaida;
        }

        var vivas = await db.Encomendas.Include(e => e.Itens).Where(e => encomendaIds.Contains(e.Id)).ToListAsync(ct);
        foreach (var pedido in dados.Itens)
        {
            vivas.SelectMany(e => e.Itens).First(i => i.Id == pedido.ItemDeEncomendaId).Entregue += pedido.Quantidade;
        }

        vivas.ForEach(e => e.Reavaliar());
        try
        {
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeEncomenda.Conflito<ResultadoDaEntregaDto>();
        }

        db.ChangeTracker.Clear();
        return ResultadoDeEncomenda.Ok(new ResultadoDaEntregaDto(venda.Valor!.Id, venda.Valor.Referencia, encomendaIds));
    }

    public async Task<ResultadoDeEncomenda<EncomendaDto>> CancelarAsync(Guid id, CancelamentoDeEncomendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("motivo", "Explique o motivo do cancelamento.");
        }

        var existente = await db.Encomendas.AsNoTracking().Include(e => e.Itens).FirstOrDefaultAsync(e => e.Id == id, ct);
        if (existente is null)
        {
            return ResultadoDeEncomenda.NaoEncontrado<EncomendaDto>();
        }

        if (existente.Status == StatusDaEncomenda.Cancelada)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>("A encomenda já está cancelada.");
        }

        if (existente.Itens.Any(i => i.Entregue > 0))
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>("A encomenda já teve entrega: cancele a venda da entrega, ou entregue o que falta.");
        }

        var data = dados.Data ?? Hoje;
        await using var transacao = await db.Database.BeginTransactionAsync(ct);

        var titulos = await receber.CancelarDeOrigemAsync(Encomenda.OrigemDosTitulos, id, data, motivo, ct);
        if (!titulos.Sucesso)
        {
            return titulos.Falha switch
            {
                FalhaDeTitulo.Conflito => ResultadoDeEncomenda.Conflito<EncomendaDto>(),
                FalhaDeTitulo.Invalido => ResultadoDeEncomenda.Invalido<EncomendaDto>(titulos.Campo!, titulos.Mensagem!),
                _ => ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(titulos.Mensagem ?? "As contas a receber da encomenda não puderam ser canceladas."),
            };
        }

        // A peça do estoque nunca saiu dele: cancelar só a libera. Só o produzido pode virar entrada.
        var produzidos = existente.Itens.Where(i => !i.DoEstoque && i.SkuId != null && i.Fabricada > 0).ToList();
        if (dados.GerarEstoque && produzidos.Count > 0)
        {
            var entrada = await estoque.AplicarAsync(
                [.. produzidos.Select(i => new MovimentoDeSku(i.SkuId!.Value, TipoDeMovimentacao.Entrada, i.Fabricada))],
                Encomenda.OrigemDosTitulos,
                id,
                $"Cancelamento da encomenda {Referenciar(existente.Numero)}: peças fabricadas viram estoque",
                ExigenciaDeSaldo.Nenhuma,
                ct);
            if (!entrada.Sucesso)
            {
                return entrada.Falha == FalhaDeLote.Conflito
                    ? ResultadoDeEncomenda.Conflito<EncomendaDto>()
                    : ResultadoDeEncomenda.NaoPermitido<EncomendaDto>("Não foi possível gerar o estoque do que foi fabricado.");
            }
        }

        try
        {
            var encomenda = await db.Encomendas.Include(e => e.Itens).FirstAsync(e => e.Id == id, ct);
            encomenda.Cancelar(data, Texto.Limitar(motivo, 300));
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeEncomenda.Conflito<EncomendaDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    /// <summary>
    /// Sem a política de vender sem estoque, só se separa peça livre (o saldo menos o já separado em outras encomendas). Devolve a recusa.
    /// </summary>
    private async Task<string?> ConferirSePodeSepararAsync(Encomenda encomenda, CancellationToken ct)
    {
        var pedidas = encomenda.Itens.Where(i => i.DoEstoque).ToDictionary(i => i.SkuId!.Value, i => i.Solicitada);
        if (pedidas.Count == 0 || (await configuracao.ObterAsync(ct)).PermitirVendaSemEstoque)
        {
            return null;
        }

        await reservas.TravarAsync(ct);
        var ids = pedidas.Keys.ToList();
        var separadas = await reservas.PorSkuAsync(ids, ct);
        var saldos = await db.Skus.AsNoTracking().Where(s => ids.Contains(s.Id))
            .Select(s => new { s.Id, Nome = s.Produto.Referencia + " " + s.Tamanho.Nome, Saldo = s.Saldo == null ? 0 : s.Saldo.Quantidade })
            .ToDictionaryAsync(s => s.Id, ct);

        var semPeca = pedidas
            .Select(p => (Sku: p.Key, Pedida: p.Value, Separada: separadas.GetValueOrDefault(p.Key), Livre: Math.Max(saldos[p.Key].Saldo - separadas.GetValueOrDefault(p.Key), 0)))
            .Where(p => p.Pedida > p.Livre)
            .Select(p => new SkuSemSaldo(p.Sku, p.Livre, p.Pedida, p.Separada).Descrever(saldos[p.Sku].Nome))
            .ToList();
        return semPeca.Count == 0 ? null : "Sem saldo: " + string.Join("; ", semPeca) + ".";
    }

    /// <summary>Dá a saída das peças que estavam separadas, ligada à venda da entrega. Devolve a recusa, ou nada.</summary>
    private async Task<ResultadoDeEncomenda<ResultadoDaEntregaDto>?> TirarSeparadasAsync(IReadOnlyList<MovimentoDeSku> movimentos, VendaDto venda, CancellationToken ct)
    {
        var politica = await configuracao.ObterAsync(ct);
        var lote = await estoque.AplicarAsync(
            movimentos,
            Venda.OrigemDosTitulos,
            venda.Id,
            $"Venda {venda.Referencia}: separadas na encomenda",
            politica.PermitirVendaSemEstoque ? ExigenciaDeSaldo.Nenhuma : ExigenciaDeSaldo.Fisico,
            ct);
        if (lote.Sucesso)
        {
            return null;
        }

        if (lote.Falha == FalhaDeLote.Conflito)
        {
            return ResultadoDeEncomenda.Conflito<ResultadoDaEntregaDto>();
        }

        var ids = lote.SemSaldo.Select(s => s.SkuId).ToList();
        var nomes = await db.Skus.AsNoTracking().Where(s => ids.Contains(s.Id)).Select(s => new { s.Id, Nome = s.Produto.Referencia + " " + s.Tamanho.Nome }).ToDictionaryAsync(s => s.Id, s => s.Nome, ct);
        return ResultadoDeEncomenda.NaoPermitido<ResultadoDaEntregaDto>("Sem saldo: " + string.Join("; ", lote.SemSaldo.Select(s => s.Descrever(nomes[s.SkuId]))) + ".");
    }

    private static ResultadoDeEncomenda<T> Recusar<T>(RecusaDoRecebimento recusa) =>
        recusa.Falha == FalhaDeTitulo.Invalido ? ResultadoDeEncomenda.Invalido<T>(recusa.Campo!, recusa.Mensagem) : ResultadoDeEncomenda.NaoPermitido<T>(recusa.Mensagem);

    private static SituacaoDoPrazo Prazo(StatusDaEncomenda status, DateOnly previsao, DateOnly hoje, DateOnly limite) =>
        status is not (StatusDaEncomenda.Aberta or StatusDaEncomenda.EmProducao or StatusDaEncomenda.Pronta) ? SituacaoDoPrazo.NoPrazo
        : previsao < hoje ? SituacaoDoPrazo.Atrasada
        : previsao <= limite ? SituacaoDoPrazo.Proxima
        : SituacaoDoPrazo.NoPrazo;

    internal static (string Campo, string Mensagem)? ValidarPedido(EncomendaRequest dados, DateOnly hoje)
    {
        if (dados.ClienteId == Guid.Empty)
        {
            return ("clienteId", "Escolha o cliente.");
        }

        if (dados.DataDoPedido > hoje)
        {
            return ("dataDoPedido", "A data do pedido não pode ser no futuro.");
        }

        if (dados.PrevisaoDeEntrega < dados.DataDoPedido)
        {
            return ("previsaoDeEntrega", "A previsão de entrega não pode ser antes do pedido.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (dados.Itens is not { Count: > 0 })
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Count > 200)
        {
            return ("itens", "A encomenda aceita no máximo 200 itens.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            if (ValidacaoDoItem.Conferir(item, i) is { } recusado)
            {
                return recusado;
            }

            if (item.Quantidade is < 1 or > 99_999)
            {
                return ($"itens[{i}].quantidade", "A quantidade vai de 1 a 99999.");
            }

            if (item.PrecoUnitario is { } preco && (preco < 0 || preco > 999_999m || preco != decimal.Round(preco, 2)))
            {
                return ($"itens[{i}].precoUnitario", "O preço não pode ser negativo e tem no máximo 2 casas.");
            }
        }

        return ValidarPagamentos(dados.Pagamentos);
    }

    private static (string Campo, string Mensagem)? ValidarEntrega(EntregaRequest dados, DateOnly hoje)
    {
        if (dados.ClienteId == Guid.Empty)
        {
            return ("clienteId", "Escolha o cliente.");
        }

        if (dados.Data > hoje)
        {
            return ("data", "A data da entrega não pode ser no futuro.");
        }

        if (dados.Itens is null || dados.ItensDeEstoque is null)
        {
            return ("itens", "Informe o que está sendo entregue.");
        }

        if (dados.Itens.Count + dados.ItensDeEstoque.Count == 0)
        {
            return ("itens", "Informe ao menos um item.");
        }

        if (dados.Itens.Select(i => i.ItemDeEncomendaId).Distinct().Count() != dados.Itens.Count || dados.Itens.Any(i => i.ItemDeEncomendaId == Guid.Empty || i.Quantidade is < 1 or > 99_999))
        {
            return ("itens", "Há item repetido, sem encomenda ou com quantidade fora de 1 a 99999.");
        }

        for (var i = 0; i < dados.ItensDeEstoque.Count; i++)
        {
            var item = dados.ItensDeEstoque[i];
            if (item.SkuId == Guid.Empty || item.Quantidade is < 1 or > 99_999 || item.Desconto < 0 || item.PrecoUnitario is < 0)
            {
                return ($"itensDeEstoque[{i}]", "Escolha o produto e o tamanho, com quantidade de 1 a 99999 e sem valores negativos.");
            }
        }

        if (dados.Desconto < 0 || dados.Desconto != decimal.Round(dados.Desconto, 2))
        {
            return ("desconto", "O desconto não pode ser negativo e tem no máximo 2 casas.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        return ValidarPagamentos(dados.Pagamentos);
    }

    private static (string Campo, string Mensagem)? ValidarPagamentos(IReadOnlyList<PagamentoDaVendaRequest>? pagamentos)
    {
        if (pagamentos is null)
        {
            return ("pagamentos", "Informe os pagamentos (pode ser nenhum).");
        }

        if (pagamentos.Count > 10)
        {
            return ("pagamentos", "No máximo 10 pagamentos.");
        }

        for (var i = 0; i < pagamentos.Count; i++)
        {
            var p = pagamentos[i];
            if (p.MeioDePagamentoId == Guid.Empty)
            {
                return ($"pagamentos[{i}].meioDePagamentoId", "Escolha o meio de pagamento.");
            }

            if (p.Valor <= 0 || p.Valor > 999_999_999m || p.Valor != decimal.Round(p.Valor, 2))
            {
                return ($"pagamentos[{i}].valor", "O valor do pagamento deve ser maior que zero, com até 2 casas.");
            }

            if (p.Parcelas is < 1 or > 24)
            {
                return ($"pagamentos[{i}].parcelas", "As parcelas vão de 1 a 24.");
            }
        }

        return null;
    }

    private static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Encomenda.PrefixoPadrao(), numero);
}
