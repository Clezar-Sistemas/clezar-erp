using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>
/// Remessa, acerto e cancelamento das fichas de consignação. A remessa e o acerto saem numa transação só: número, estoque, venda do
/// vendido (com o que faltou pagar a receber do revendedor), devolução ao estoque e, se pedido, a nova ficha com o saldo mantido. Se
/// qualquer parte é recusada, nada é gravado. Duas pessoas acertando a mesma ficha ao mesmo tempo não se atropelam: a segunda recebe conflito.
/// </summary>
public sealed class FichaService(
    ClezarDbContext db,
    INumeracao numeracao,
    IMovimentadorDeEstoque estoque,
    IRegistradorDeVendaDeDocumento vendas,
    IConfiguracaoDeVendasService configuracao,
    IArmazenamentoDeImagens armazenamento,
    TimeProvider relogio) : IFichaService
{
    public const string Origem = "Ficha";

    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    private static MapaDeListagem<Ficha> CriarMapa(DateOnly hoje) => new MapaDeListagem<Ficha>(f => f.Id)
        .Busca(f => f.Revendedor.Nome)
        .Ordenavel("envio", f => f.DataDeEnvio, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("numero", f => f.Numero)
        .Ordenavel("revendedor", f => f.Revendedor.Nome)
        .Ordenavel("prazo", f => f.PrazoDeAcerto)
        .Ordenavel("status", f => f.Status)
        .FiltroIgual("status", f => f.Status, texto => (Enum.TryParse<StatusDaFicha>(texto, true, out var status), status))
        .FiltroIgual("revendedorId", f => f.RevendedorId, texto => (Guid.TryParse(texto, out var id), id))
        .Filtro("situacao", texto => texto.Trim().ToLowerInvariant() switch
        {
            "atrasada" => f => (f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial) && f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje,
            _ => throw new ListagemInvalidaException("filtro.situacao", "A situação é 'atrasada'."),
        })
        .Filtro("envio", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("envio", texto);
            return f => (de == null || f.DataDeEnvio >= de) && (ate == null || f.DataDeEnvio <= ate);
        })
        .Filtro("prazo", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("prazo", texto);
            return f => f.PrazoDeAcerto != null && (de == null || f.PrazoDeAcerto >= de) && (ate == null || f.PrazoDeAcerto <= ate);
        });

    public async Task<PaginaDeResultado<FichaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Fichas.AsNoTracking(), parametros, TipoDeNumeracao.Ficha, ct);
        var pagina = await origem.ListarAsync(
            CriarMapa(hoje),
            ajustados,
            f => new FichaResumoDto(
                f.Id,
                f.Numero,
                "",
                f.DataDeEnvio,
                f.PrazoDeAcerto,
                f.RevendedorId,
                f.Revendedor.Nome,
                f.Status,
                (f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial) && f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje,
                f.Itens.Sum(i => i.Enviada),
                f.Status == StatusDaFicha.Cancelada ? 0 : f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida),
                f.Status == StatusDaFicha.Cancelada ? 0m : f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario)),
            ct);

        return new PaginaDeResultado<FichaResumoDto>([.. pagina.Itens.Select(f => f with { Referencia = Referenciar(f.Numero) })], pagina.Total);
    }

    public async Task<TotaisDeFichasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Fichas.AsNoTracking(), parametros, TipoDeNumeracao.Ficha, ct);
        var emAberto = origem.Filtrar(CriarMapa(hoje), ajustados).Where(f => f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial);

        return new TotaisDeFichasDto(
            await emAberto.CountAsync(ct),
            await emAberto.CountAsync(f => f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje, ct),
            await emAberto.SumAsync(f => (int?)f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida), ct) ?? 0,
            await emAberto.SumAsync(f => (decimal?)f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario), ct) ?? 0m);
    }

    public async Task<ResultadoDeFicha<FichaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var ficha = await db.Fichas.AsNoTracking()
            .Include(f => f.Revendedor)
            .Include(f => f.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Produto)
            .Include(f => f.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Tamanho)
            .Include(f => f.Acertos).ThenInclude(a => a.Itens)
            .AsSplitQuery()
            .FirstOrDefaultAsync(f => f.Id == id, ct);
        if (ficha is null)
        {
            return ResultadoDeFicha.NaoEncontrado<FichaDto>();
        }

        var vendaIds = ficha.Acertos.Where(a => a.VendaId != null).Select(a => a.VendaId!.Value).ToList();
        var vendasDosAcertos = await db.Vendas.AsNoTracking().Where(v => vendaIds.Contains(v.Id)).Select(v => new { v.Id, v.Numero, v.Status }).ToDictionaryAsync(v => v.Id, ct);
        var novaIds = ficha.Acertos.Where(a => a.NovaFichaId != null).Select(a => a.NovaFichaId!.Value).ToList();
        var novas = await db.Fichas.AsNoTracking().Where(f => novaIds.Contains(f.Id)).Select(f => new { f.Id, f.Numero }).ToDictionaryAsync(f => f.Id, ct);

        var fotos = await FotosPrincipais.DosProdutosAsync(db, armazenamento, ficha.Itens.Select(i => i.Sku.ProdutoId), ct);
        var hoje = Hoje;
        var emPoder = ficha.Status == StatusDaFicha.Cancelada ? 0 : ficha.PecasEmPoder;
        return ResultadoDeFicha.Ok(new FichaDto(
            ficha.Id,
            ficha.Numero,
            Referenciar(ficha.Numero),
            ficha.DataDeEnvio,
            ficha.PrazoDeAcerto,
            ficha.ComissaoPercentual,
            ficha.RevendedorId,
            ficha.Revendedor.Nome,
            ficha.Status,
            EstaAtrasada(ficha, hoje),
            ficha.Observacao,
            ficha.CanceladaEm,
            ficha.MotivoDoCancelamento,
            emPoder,
            ficha.Status == StatusDaFicha.Cancelada ? 0m : ficha.Itens.Sum(i => i.Saldo * i.PrecoUnitario),
            [.. ficha.Itens.OrderBy(i => i.Ordem).Select(i => new ItemDeFichaDto(i.Id, i.Ordem, i.SkuId, i.Sku.ProdutoId, i.Sku.Produto.Referencia, i.Sku.Produto.Nome, i.Sku.Tamanho.Nome, i.Enviada, i.Vendida, i.Devolvida, i.Transferida, i.Saldo, i.PrecoUnitario, fotos.GetValueOrDefault(i.Sku.ProdutoId)))],
            [.. ficha.Acertos.OrderBy(a => a.Data).ThenBy(a => a.CriadoEm).Select(a => new AcertoDeFichaDto(
                a.Id,
                a.Data,
                a.Itens.Sum(i => i.Vendida),
                a.Itens.Sum(i => i.Devolvida),
                a.Itens.Sum(i => i.Transferida),
                a.VendaId,
                a.VendaId is { } v && vendasDosAcertos.TryGetValue(v, out var venda) ? Referencia.Formatar(TipoDeNumeracao.Venda.PrefixoPadrao(), venda.Numero) : null,
                a.VendaId is { } vc && vendasDosAcertos.TryGetValue(vc, out var cancelada) && cancelada.Status == StatusDaVenda.Cancelada,
                a.NovaFichaId,
                a.NovaFichaId is { } n && novas.TryGetValue(n, out var nova) ? Referenciar(nova.Numero) : null,
                a.Observacao))],
            ficha.Version));
    }

    public async Task<ResultadoDeFicha<FichaDto>> RegistrarAsync(FichaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidarRemessa(dados, Hoje) is { } invalida)
        {
            return ResultadoDeFicha.Invalido<FichaDto>(invalida.Campo, invalida.Mensagem);
        }

        if (!await db.Revendedores.AnyAsync(r => r.Id == dados.RevendedorId && r.Ativo, ct))
        {
            return ResultadoDeFicha.Invalido<FichaDto>("revendedorId", "O revendedor não foi encontrado ou está desativado.");
        }

        var itens = Agrupar(dados.Itens);
        var skus = await CarregarSkusAsync(itens.Select(i => i.SkuId), ct);
        if (skus.Count != itens.Count)
        {
            return ResultadoDeFicha.Invalido<FichaDto>("itens", "Há produto ou tamanho que não existe.");
        }

        if (skus.Values.FirstOrDefault(s => !s.Produto.Ativo) is { } desativado)
        {
            return ResultadoDeFicha.Invalido<FichaDto>("itens", $"O produto {desativado.Produto.Referencia} está desativado.");
        }

        var ficha = NovaFicha(dados.RevendedorId, dados.DataDeEnvio, dados.PrazoDeAcerto, dados.ComissaoPercentual, dados.Observacao);
        AdicionarItens(ficha, itens, skus);

        // Sem Commit, sair daqui desfaz tudo: o número, o estoque e a ficha.
        await using var transacao = db.Database.CurrentTransaction is null ? await db.Database.BeginTransactionAsync(ct) : null;
        ficha.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Ficha, ct);
        if (await SairDoEstoqueAsync(ficha, skus, ct) is { } recusa)
        {
            return ResultadoDeFicha.NaoPermitido<FichaDto>(recusa.Mensagem ?? "As peças não puderam sair do estoque.") with { Falha = recusa.Falha == FalhaDeLote.Conflito ? FalhaDeFicha.Conflito : FalhaDeFicha.NaoPermitido };
        }

        db.Fichas.Add(ficha);
        await db.SaveChangesAsync(ct);
        if (transacao is not null)
        {
            await transacao.CommitAsync(ct);
        }

        db.ChangeTracker.Clear();

        return await ObterAsync(ficha.Id, ct);
    }

    public async Task<ResultadoDeFicha<ResultadoDoAcertoDto>> AcertarAsync(Guid id, AcertoDeFichaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidarAcerto(dados, Hoje) is { } invalido)
        {
            return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>(invalido.Campo, invalido.Mensagem);
        }

        var ficha = await db.Fichas.AsNoTracking().Include(f => f.Itens).FirstOrDefaultAsync(f => f.Id == id, ct);
        if (ficha is null)
        {
            return ResultadoDeFicha.NaoEncontrado<ResultadoDoAcertoDto>();
        }

        if (ficha.Status is StatusDaFicha.Finalizada or StatusDaFicha.Cancelada)
        {
            return ResultadoDeFicha.NaoPermitido<ResultadoDoAcertoDto>(ficha.Status == StatusDaFicha.Finalizada ? "A ficha já está finalizada: não há peça com o revendedor." : "A ficha está cancelada.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var pedido = dados.Itens[i];
            var item = ficha.Itens.FirstOrDefault(x => x.Id == pedido.ItemDeFichaId);
            if (item is null)
            {
                return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>($"itens[{i}].itemDeFichaId", "O item não é desta ficha.");
            }

            if (pedido.Vendida + pedido.Devolvida > item.Saldo)
            {
                return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>($"itens[{i}].vendida", $"Vendida mais devolvida passa do que está com o revendedor ({item.Saldo}).");
            }
        }

        var novosItens = dados.NovaFicha is null ? [] : Agrupar(dados.NovaFicha.Itens);
        var skusNovos = await CarregarSkusAsync(novosItens.Select(i => i.SkuId), ct);
        if (skusNovos.Count != novosItens.Count)
        {
            return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>("novaFicha.itens", "Há produto ou tamanho que não existe.");
        }

        if (skusNovos.Values.FirstOrDefault(s => !s.Produto.Ativo) is { } desativado)
        {
            return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>("novaFicha.itens", $"O produto {desativado.Produto.Referencia} está desativado.");
        }

        await using var transacao = await db.Database.BeginTransactionAsync(ct);

        // A venda vem primeiro: gerar as contas limpa o rastreamento do contexto, e a ficha só é lida de novo depois dela.
        Guid? vendaId = null;
        var vendidas = dados.Itens.Where(p => p.Vendida > 0).ToList();
        if (vendidas.Count > 0)
        {
            var itensDaVenda = vendidas.Select(p =>
            {
                var item = ficha.Itens.First(x => x.Id == p.ItemDeFichaId);
                var comissao = decimal.Round(p.Vendida * item.PrecoUnitario * ficha.ComissaoPercentual / 100m, 2, MidpointRounding.AwayFromZero);
                return new ItemDeVendaDeDocumento(item.SkuId, p.Vendida, item.PrecoUnitario, comissao, OrigemDoItem.Ficha, item.Id);
            }).ToList();

            var venda = await vendas.RegistrarAsync(
                new VendaDeDocumento(null, ficha.RevendedorId, dados.Data, OrigemDaVenda.Ficha, TipoDePreco.Atacado, itensDaVenda, 0m, dados.Pagamentos, dados.VencimentoDoRestante, dados.Observacao),
                ct);
            if (!venda.Sucesso)
            {
                return venda.Falha switch
                {
                    FalhaDeVenda.Invalido => ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>(venda.Campo!, venda.Mensagem!),
                    FalhaDeVenda.Conflito => ResultadoDeFicha.Conflito<ResultadoDoAcertoDto>(),
                    _ => ResultadoDeFicha.NaoPermitido<ResultadoDoAcertoDto>(venda.Mensagem ?? "A venda do acerto não pôde ser registrada."),
                };
            }

            vendaId = venda.Valor!.Id;
        }
        else if (dados.Pagamentos.Count > 0)
        {
            return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>("pagamentos", "Só há pagamento quando algo foi vendido.");
        }

        var devolvidas = dados.Itens.Where(p => p.Devolvida > 0).ToList();
        if (devolvidas.Count > 0)
        {
            var devolucao = await estoque.AplicarAsync(
                [.. devolvidas.Select(p => new MovimentoDeSku(ficha.Itens.First(x => x.Id == p.ItemDeFichaId).SkuId, TipoDeMovimentacao.Devolucao, p.Devolvida))],
                Origem,
                ficha.Id,
                $"Devolução da ficha {Referenciar(ficha.Numero)}",
                ExigenciaDeSaldo.Nenhuma,
                ct);
            if (!devolucao.Sucesso)
            {
                return devolucao.Falha == FalhaDeLote.Conflito
                    ? ResultadoDeFicha.Conflito<ResultadoDoAcertoDto>()
                    : ResultadoDeFicha.NaoPermitido<ResultadoDoAcertoDto>("Não foi possível devolver as peças ao estoque.");
            }
        }

        var viva = await db.Fichas.Include(f => f.Itens).FirstAsync(f => f.Id == id, ct);
        var acerto = new AcertoDeFicha { FichaId = id, Data = dados.Data, VendaId = vendaId, Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim() };
        var doAcerto = new Dictionary<Guid, ItemDeAcerto>();
        foreach (var pedido in dados.Itens)
        {
            var item = viva.Itens.First(x => x.Id == pedido.ItemDeFichaId);
            item.Vendida += pedido.Vendida;
            item.Devolvida += pedido.Devolvida;
            doAcerto[item.Id] = new ItemDeAcerto { AcertoId = acerto.Id, ItemDeFichaId = item.Id, Vendida = pedido.Vendida, Devolvida = pedido.Devolvida };
        }

        Ficha? nova = null;
        if (dados.NovaFicha is { } pedidoNova)
        {
            nova = NovaFicha(viva.RevendedorId, dados.Data, pedidoNova.PrazoDeAcerto ?? viva.PrazoDeAcerto, pedidoNova.ComissaoPercentual ?? viva.ComissaoPercentual, dados.Observacao);
            nova.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Ficha, ct);

            // O saldo que continuava com o revendedor passa para a nova ficha sem mexer no estoque; só os itens novos saem dele.
            var ordem = 1;
            foreach (var item in viva.Itens.OrderBy(i => i.Ordem).Where(i => i.Saldo > 0))
            {
                nova.Itens.Add(new ItemDeFicha { FichaId = nova.Id, Ordem = ordem++, SkuId = item.SkuId, Enviada = item.Saldo, PrecoUnitario = item.PrecoUnitario });
                if (!doAcerto.TryGetValue(item.Id, out var linha))
                {
                    linha = new ItemDeAcerto { AcertoId = acerto.Id, ItemDeFichaId = item.Id };
                    doAcerto[item.Id] = linha;
                }

                linha.Transferida = item.Saldo;
                item.Transferida += item.Saldo;
            }

            var primeiroNovo = nova.Itens.Count + 1;
            AdicionarItens(nova, novosItens, skusNovos, primeiroNovo);
            var saida = await SairDoEstoqueAsync(nova, skusNovos, ct, soDaOrdem: primeiroNovo);
            if (saida is not null)
            {
                return saida.Falha == FalhaDeLote.Conflito
                    ? ResultadoDeFicha.Conflito<ResultadoDoAcertoDto>()
                    : ResultadoDeFicha.NaoPermitido<ResultadoDoAcertoDto>(saida.Mensagem ?? "As peças novas não puderam sair do estoque.");
            }

            if (nova.Itens.Count == 0)
            {
                return ResultadoDeFicha.Invalido<ResultadoDoAcertoDto>("novaFicha", "A nova ficha ficaria sem nenhuma peça: não há saldo mantido nem item novo.");
            }

            nova.Reavaliar();
            acerto.NovaFichaId = nova.Id;
            db.Fichas.Add(nova);
        }

        acerto.Itens.AddRange(doAcerto.Values);
        db.AcertosDeFicha.Add(acerto);
        viva.Reavaliar();

        try
        {
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeFicha.Conflito<ResultadoDoAcertoDto>();
        }

        db.ChangeTracker.Clear();
        var atualizada = await ObterAsync(id, ct);
        return ResultadoDeFicha.Ok(new ResultadoDoAcertoDto(atualizada.Valor!, vendaId, nova?.Id));
    }

    public async Task<ResultadoDeFicha<FichaDto>> CancelarAsync(Guid id, CancelamentoDeFichaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return ResultadoDeFicha.Invalido<FichaDto>("motivo", "Explique o motivo do cancelamento.");
        }

        var existente = await db.Fichas.AsNoTracking().Include(f => f.Itens).FirstOrDefaultAsync(f => f.Id == id, ct);
        if (existente is null)
        {
            return ResultadoDeFicha.NaoEncontrado<FichaDto>();
        }

        if (existente.Status != StatusDaFicha.Aberta)
        {
            return ResultadoDeFicha.NaoPermitido<FichaDto>(existente.Status == StatusDaFicha.Cancelada ? "A ficha já está cancelada." : "A ficha já teve acerto: acerte o que sobrou (devolvendo as peças) em vez de cancelar.");
        }

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        var devolucao = await estoque.AplicarAsync(
            [.. existente.Itens.Select(i => new MovimentoDeSku(i.SkuId, TipoDeMovimentacao.Devolucao, i.Enviada))],
            Origem,
            id,
            $"Cancelamento da ficha {Referenciar(existente.Numero)}",
            ExigenciaDeSaldo.Nenhuma,
            ct);
        if (!devolucao.Sucesso)
        {
            return devolucao.Falha == FalhaDeLote.Conflito
                ? ResultadoDeFicha.Conflito<FichaDto>()
                : ResultadoDeFicha.NaoPermitido<FichaDto>("Não foi possível devolver as peças ao estoque.");
        }

        try
        {
            var ficha = await db.Fichas.FirstAsync(f => f.Id == id, ct);
            ficha.Cancelar(dados.Data ?? Hoje, Texto.Limitar(motivo, 300));
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeFicha.Conflito<FichaDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    public async Task<IReadOnlyList<LinhaDeRevendedorDto>> EmAbertoPorRevendedorAsync(CancellationToken ct)
    {
        var hoje = Hoje;
        var agrupadas = await db.Fichas.AsNoTracking()
            .Where(f => f.Status == StatusDaFicha.Aberta || f.Status == StatusDaFicha.Parcial)
            .GroupBy(f => new { f.RevendedorId, f.Revendedor.Nome })
            .Select(g => new
            {
                g.Key.RevendedorId,
                g.Key.Nome,
                Fichas = g.Count(),
                Atrasadas = g.Count(f => f.PrazoDeAcerto != null && f.PrazoDeAcerto < hoje),
                Pecas = g.Sum(f => f.Itens.Sum(i => i.Enviada - i.Vendida - i.Devolvida - i.Transferida)),
                Valor = g.Sum(f => f.Itens.Sum(i => (i.Enviada - i.Vendida - i.Devolvida - i.Transferida) * i.PrecoUnitario)),
                MaisAntiga = g.Min(f => f.DataDeEnvio),
            })
            .ToListAsync(ct);

        return [.. agrupadas
            .OrderByDescending(l => l.Valor)
            .ThenBy(l => l.Nome, StringComparer.CurrentCultureIgnoreCase)
            .Select(l => new LinhaDeRevendedorDto(l.RevendedorId, l.Nome, l.Fichas, l.Atrasadas, l.Pecas, l.Valor, l.MaisAntiga))];
    }

    /// <summary>Tira do estoque as peças enviadas (a partir do item de ordem <paramref name="soDaOrdem"/>). Devolve a recusa, ou nada.</summary>
    private async Task<RecusaDeEstoque?> SairDoEstoqueAsync(Ficha ficha, Dictionary<Guid, Sku> skus, CancellationToken ct, int soDaOrdem = 1)
    {
        var politica = await configuracao.ObterAsync(ct);
        var lote = await estoque.AplicarAsync(
            [.. ficha.Itens.Where(i => i.Ordem >= soDaOrdem).Select(i => new MovimentoDeSku(i.SkuId, TipoDeMovimentacao.Saida, i.Enviada))],
            Origem,
            ficha.Id,
            $"Envio da ficha {Referenciar(ficha.Numero)}",
            politica.PermitirVendaSemEstoque ? ExigenciaDeSaldo.Nenhuma : ExigenciaDeSaldo.Disponivel,
            ct);
        if (lote.Sucesso)
        {
            return null;
        }

        return new RecusaDeEstoque(
            lote.Falha,
            lote.Falha == FalhaDeLote.SaldoInsuficiente ? "Sem saldo: " + string.Join("; ", lote.SemSaldo.Select(s => s.Descrever($"{skus[s.SkuId].Produto.Referencia} {skus[s.SkuId].Tamanho.Nome}"))) + "." : null);
    }

    private sealed record RecusaDeEstoque(FalhaDeLote? Falha, string? Mensagem);

    private static Ficha NovaFicha(Guid revendedorId, DateOnly envio, DateOnly? prazo, decimal comissao, string? observacao) => new()
    {
        RevendedorId = revendedorId,
        DataDeEnvio = envio,
        PrazoDeAcerto = prazo,
        ComissaoPercentual = comissao,
        Observacao = string.IsNullOrWhiteSpace(observacao) ? null : observacao.Trim(),
    };

    private static void AdicionarItens(Ficha ficha, IReadOnlyList<ItemDeFichaRequest> itens, Dictionary<Guid, Sku> skus, int primeiraOrdem = 1)
    {
        var ordem = primeiraOrdem;
        foreach (var item in itens)
        {
            ficha.Itens.Add(new ItemDeFicha { FichaId = ficha.Id, Ordem = ordem++, SkuId = item.SkuId, Enviada = item.Quantidade, PrecoUnitario = skus[item.SkuId].PrecoAtacadoEfetivo });
        }
    }

    /// <summary>O mesmo SKU em duas linhas vira uma só.</summary>
    private static List<ItemDeFichaRequest> Agrupar(IReadOnlyList<ItemDeFichaRequest> itens) =>
        [.. itens.GroupBy(i => i.SkuId).Select(g => new ItemDeFichaRequest(g.Key, g.Sum(i => i.Quantidade)))];

    private async Task<Dictionary<Guid, Sku>> CarregarSkusAsync(IEnumerable<Guid> ids, CancellationToken ct)
    {
        var lista = ids.Distinct().ToList();
        return await db.Skus.AsNoTracking().Include(s => s.Produto).Include(s => s.Tamanho).Where(s => lista.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
    }

    internal static (string Campo, string Mensagem)? ValidarRemessa(FichaRequest dados, DateOnly hoje)
    {
        if (dados.RevendedorId == Guid.Empty)
        {
            return ("revendedorId", "Escolha o revendedor.");
        }

        if (dados.DataDeEnvio > hoje)
        {
            return ("dataDeEnvio", "A data de envio não pode ser no futuro.");
        }

        if (dados.PrazoDeAcerto is { } prazo && prazo < dados.DataDeEnvio)
        {
            return ("prazoDeAcerto", "O prazo de acerto não pode ser antes do envio.");
        }

        if (!ComissaoValida(dados.ComissaoPercentual))
        {
            return ("comissaoPercentual", "A comissão vai de 0 a 100%, com até 2 casas.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        return ValidarItens(dados.Itens, "itens");
    }

    private static (string Campo, string Mensagem)? ValidarAcerto(AcertoDeFichaRequest dados, DateOnly hoje)
    {
        if (dados.Data > hoje)
        {
            return ("data", "A data do acerto não pode ser no futuro.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ("observacao", "A observação tem no máximo 1000 letras.");
        }

        if (dados.Itens is null || dados.Pagamentos is null)
        {
            return ("itens", "Informe o que foi vendido e devolvido.");
        }

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            if (item.ItemDeFichaId == Guid.Empty || item.Vendida < 0 || item.Devolvida < 0 || item.Vendida > 99_999 || item.Devolvida > 99_999)
            {
                return ($"itens[{i}].vendida", "Vendida e devolvida não podem ser negativas.");
            }
        }

        if (dados.Itens.Select(i => i.ItemDeFichaId).Distinct().Count() != dados.Itens.Count)
        {
            return ("itens", "Há item repetido no acerto.");
        }

        if (dados.Itens.All(i => i.Vendida == 0 && i.Devolvida == 0) && dados.NovaFicha is null)
        {
            return ("itens", "Informe o que foi vendido ou devolvido.");
        }

        if (dados.NovaFicha is { } nova)
        {
            if (nova.ComissaoPercentual is { } comissao && !ComissaoValida(comissao))
            {
                return ("novaFicha.comissaoPercentual", "A comissão vai de 0 a 100%, com até 2 casas.");
            }

            if (nova.Itens is null)
            {
                return ("novaFicha.itens", "Informe os itens novos (pode ser nenhum).");
            }

            if (nova.Itens.Count > 0 && ValidarItens(nova.Itens, "novaFicha.itens") is { } itensInvalidos)
            {
                return itensInvalidos;
            }
        }

        return null;
    }

    private static (string Campo, string Mensagem)? ValidarItens(IReadOnlyList<ItemDeFichaRequest> itens, string campo)
    {
        if (itens is not { Count: > 0 })
        {
            return (campo, "Informe ao menos um item.");
        }

        if (itens.Count > 200)
        {
            return (campo, "A ficha aceita no máximo 200 itens.");
        }

        for (var i = 0; i < itens.Count; i++)
        {
            if (itens[i].SkuId == Guid.Empty)
            {
                return ($"{campo}[{i}].skuId", "Escolha o produto e o tamanho.");
            }

            if (itens[i].Quantidade is < 1 or > 99_999)
            {
                return ($"{campo}[{i}].quantidade", "A quantidade vai de 1 a 99999.");
            }
        }

        return null;
    }

    private static bool ComissaoValida(decimal comissao) => comissao is >= 0 and <= 100 && comissao == decimal.Round(comissao, 2);

    private static bool EstaAtrasada(Ficha f, DateOnly hoje) => f.Status is StatusDaFicha.Aberta or StatusDaFicha.Parcial && f.PrazoDeAcerto is { } prazo && prazo < hoje;

    private static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Ficha.PrefixoPadrao(), numero);
}
