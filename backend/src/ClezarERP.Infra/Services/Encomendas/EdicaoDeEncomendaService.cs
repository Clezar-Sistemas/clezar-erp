using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Domain.Entities.Encomendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Encomendas;

/// <summary>Corrige uma encomenda. Itens, separação no estoque e contas a receber mudam numa transação só.</summary>
public sealed class EdicaoDeEncomendaService(
    ClezarDbContext db,
    IContaReceberService receber,
    IReservasDeEstoque reservas,
    IConfiguracaoDeVendasService configuracao,
    IEncomendaService encomendas,
    TimeProvider relogio) : IEdicaoDeEncomendaService
{
    public async Task<ResultadoDeEncomenda<EncomendaDto>> EditarAsync(Guid id, EdicaoDeEncomendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var hoje = RelogioDoBrasil.Hoje(relogio);
        var pedido = new EncomendaRequest(dados.ClienteId, dados.DataDoPedido, dados.PrevisaoDeEntrega, dados.Itens, [], null, dados.Observacao);
        if (EncomendaService.ValidarPedido(pedido, hoje) is { } invalido)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>(invalido.Campo, invalido.Mensagem);
        }

        var atual = await db.Encomendas.AsNoTracking().Include(e => e.Itens).FirstOrDefaultAsync(e => e.Id == id, ct);
        if (atual is null)
        {
            return ResultadoDeEncomenda.NaoEncontrado<EncomendaDto>();
        }

        if (atual.Status is StatusDaEncomenda.Cancelada or StatusDaEncomenda.Entregue)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(atual.Status == StatusDaEncomenda.Cancelada ? "A encomenda está cancelada." : "A encomenda já foi toda entregue.");
        }

        if (atual.Version != dados.Versao)
        {
            return ResultadoDeEncomenda.Conflito<EncomendaDto>();
        }

        if (atual.ClienteId != dados.ClienteId && !await db.Clientes.AnyAsync(c => c.Id == dados.ClienteId && c.Ativo, ct))
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("clienteId", "O cliente não foi encontrado ou está desativado.");
        }

        var ids = dados.Itens.Where(i => i.SkuId is not null).Select(i => i.SkuId!.Value).Distinct().ToList();
        var skus = await db.Skus.AsNoTracking().Include(s => s.Produto).Include(s => s.Tamanho).Where(s => ids.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skus.Count != ids.Count)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", "Há produto ou tamanho que não existe.");
        }

        var antigos = atual.Itens.ToDictionary(ChaveDoItem.De);
        var novos = dados.Itens
            .GroupBy(ChaveDoItem.De)
            .Select(g => (g.Key, Quantidade: g.Sum(i => i.Quantidade), Preco: g.First().PrecoUnitario ?? (antigos.TryGetValue(g.Key, out var a) ? a.PrecoUnitario : skus[g.Key.SkuId!.Value].PrecoVarejoEfetivo), Observacao: ChaveDoItem.Observacoes(g)))
            .ToList();

        var teveEntrega = atual.Itens.Any(i => i.Entregue > 0);
        var mudouOPedido = atual.ClienteId != dados.ClienteId || atual.DataDoPedido != dados.DataDoPedido || novos.Count != antigos.Count
            || novos.Any(n => !antigos.TryGetValue(n.Key, out var a) || a.Solicitada != n.Quantidade || a.PrecoUnitario != n.Preco);
        if (teveEntrega && mudouOPedido)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>("A encomenda já teve entrega: só a previsão e a observação podem mudar.");
        }

        if (antigos.Values.Where(a => !a.DoEstoque && a.Fabricada > 0).FirstOrDefault(a => novos.Where(n => n.Key == ChaveDoItem.De(a)).Sum(n => n.Quantidade) < a.Fabricada) is { } fabricado)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", $"Há {fabricado.Fabricada} peça(s) já fabricada(s) de um item: a quantidade não pode ficar abaixo disso.");
        }

        var totalNovo = novos.Sum(n => Math.Round(n.Quantidade * n.Preco, 2, MidpointRounding.AwayFromZero));
        if (totalNovo <= 0)
        {
            return ResultadoDeEncomenda.Invalido<EncomendaDto>("itens", "O total da encomenda precisa ser maior que zero.");
        }

        await using var transacao = await db.Database.BeginTransactionAsync(ct);

        if (await ConferirSeparadasAsync(atual, [.. novos.Where(n => n.Key.DoEstoque).Select(n => (n.Key.SkuId!.Value, n.Quantidade))], ct) is { } semPeca)
        {
            return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(semPeca);
        }

        // As contas vêm primeiro: gerar título limpa o rastreamento do contexto, e a encomenda só é lida de novo depois.
        var diferenca = totalNovo - atual.Total;
        if (diferenca > 0)
        {
            var vencimento = dados.VencimentoDaDiferenca ?? (dados.PrevisaoDeEntrega > hoje ? dados.PrevisaoDeEntrega : hoje);
            var titulo = await receber.CriarDeOrigemAsync(
                new ContaReceberRequest(dados.ClienteId, null, $"Encomenda {Referencia.Formatar(TipoDeNumeracao.Encomenda.PrefixoPadrao(), atual.Numero)}", diferenca, 1, hoje, vencimento, null, null, null, null),
                Encomenda.OrigemDosTitulos,
                id,
                ct);
            if (!titulo.Sucesso)
            {
                return titulo.Falha == FalhaDeTitulo.Invalido
                    ? ResultadoDeEncomenda.Invalido<EncomendaDto>("vencimentoDaDiferenca", titulo.Mensagem!)
                    : ResultadoDeEncomenda.NaoPermitido<EncomendaDto>(titulo.Mensagem ?? "A conta a receber da diferença não pôde ser gerada.");
            }
        }
        else if (diferenca < 0)
        {
            var abatido = await receber.AbaterDaOrigemAsync(Encomenda.OrigemDosTitulos, id, -diferenca, ct);
            if (!abatido.Sucesso)
            {
                return ResultadoDeEncomenda.Conflito<EncomendaDto>();
            }

            if (abatido.Valor < -diferenca)
            {
                return ResultadoDeEncomenda.NaoPermitido<EncomendaDto>("O que já foi recebido passa do novo total: cancele a encomenda e refaça, ou mantenha o valor.");
            }
        }

        try
        {
            var encomenda = await db.Encomendas.Include(e => e.Itens).FirstAsync(e => e.Id == id, ct);
            if (encomenda.ClienteId != dados.ClienteId)
            {
                foreach (var titulo in await db.ContasAReceber.Where(t => t.OrigemTipo == Encomenda.OrigemDosTitulos && t.OrigemId == id).ToListAsync(ct))
                {
                    titulo.ClienteId = dados.ClienteId;
                }
            }

            encomenda.ClienteId = dados.ClienteId;
            encomenda.DataDoPedido = dados.DataDoPedido;
            encomenda.PrevisaoDeEntrega = dados.PrevisaoDeEntrega;
            encomenda.HoraDeEntrega = dados.HoraDeEntrega;
            encomenda.Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim();
            // Mesmo que só os itens mudem, a encomenda muda de versão.
            db.Entry(encomenda).Property(e => e.Observacao).IsModified = true;

            if (!teveEntrega)
            {
                var porChave = encomenda.Itens.ToDictionary(ChaveDoItem.De);
                var ordem = 1;
                foreach (var (chave, quantidade, preco, observacao) in novos)
                {
                    if (!porChave.Remove(chave, out var item))
                    {
                        item = new ItemDeEncomenda { EncomendaId = id, SkuId = chave.SkuId, Descricao = chave.Descricao, TamanhoLivre = chave.Tamanho, DoEstoque = chave.DoEstoque };
                        db.ItensDeEncomenda.Add(item);
                        encomenda.Itens.Add(item);
                    }

                    item.Ordem = ordem++;
                    item.Solicitada = quantidade;
                    item.PrecoUnitario = preco;
                    item.Observacao = observacao;
                    item.Fabricada = chave.DoEstoque ? quantidade : item.Fabricada;
                }

                foreach (var sobrou in porChave.Values)
                {
                    encomenda.Itens.Remove(sobrou);
                    db.ItensDeEncomenda.Remove(sobrou);
                }
            }

            encomenda.Reavaliar();
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeEncomenda.Conflito<EncomendaDto>();
        }

        db.ChangeTracker.Clear();
        return await encomendas.ObterAsync(id, ct);
    }

    /// <summary>Há peça livre para o que passa a ser separado do estoque? O que esta encomenda já separava continua sendo dela.</summary>
    private async Task<string?> ConferirSeparadasAsync(Encomenda atual, IReadOnlyList<(Guid SkuId, int Quantidade)> pedidas, CancellationToken ct)
    {
        if (pedidas.Count == 0 || (await configuracao.ObterAsync(ct)).PermitirVendaSemEstoque)
        {
            return null;
        }

        await reservas.TravarAsync(ct);
        var ids = pedidas.Select(p => p.SkuId).ToList();
        var separadas = await reservas.PorSkuAsync(ids, ct);
        var minhas = atual.Itens.Where(i => i.DoEstoque).ToDictionary(i => i.SkuId!.Value, i => i.Solicitada - i.Entregue);
        var saldos = await db.Skus.AsNoTracking().Where(s => ids.Contains(s.Id))
            .Select(s => new { s.Id, Nome = s.Produto.Referencia + " " + s.Tamanho.Nome, Saldo = s.Saldo == null ? 0 : s.Saldo.Quantidade })
            .ToDictionaryAsync(s => s.Id, ct);

        var semPeca = pedidas
            .Select(p => (p.SkuId, p.Quantidade, Minha: minhas.GetValueOrDefault(p.SkuId), Outras: separadas.GetValueOrDefault(p.SkuId) - minhas.GetValueOrDefault(p.SkuId)))
            .Where(p => p.Quantidade > p.Minha && p.Quantidade > Math.Max(saldos[p.SkuId].Saldo - p.Outras, 0))
            .Select(p => new SkuSemSaldo(p.SkuId, Math.Max(saldos[p.SkuId].Saldo - p.Outras, 0), p.Quantidade, p.Outras).Descrever(saldos[p.SkuId].Nome))
            .ToList();
        return semPeca.Count == 0 ? null : "Sem saldo: " + string.Join("; ", semPeca) + ".";
    }
}
