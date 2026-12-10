using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Financeiro.Extrato;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>
/// Devolução e troca. As peças voltam (ao estoque, ou à encomenda), o valor delas paga o que se leva no lugar, o que sobra abate o a receber da
/// venda e o resto sai de uma conta. Tudo numa transação: se qualquer parte é recusada, nada é gravado. A venda é travada enquanto isso, para
/// duas pessoas não devolverem a mesma peça.
/// </summary>
public sealed class DevolucaoDeVendaService(
    ClezarDbContext db,
    INumeracao numeracao,
    IMovimentadorDeEstoque estoque,
    IContaReceberService receber,
    IExtratoService extrato,
    IRegistradorDeVendaDeDocumento registrador,
    IVendaService vendas,
    IEnumerable<IOrigemDosItensDeVenda> origens,
    TimeProvider relogio) : IDevolucaoDeVendaService
{
    public async Task<ResultadoDeVenda<VendaDto>> RegistrarAsync(Guid vendaId, DevolucaoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return Invalido("motivo", "Explique o motivo da devolução.");
        }

        if (dados.Itens is not { Count: > 0 } || dados.Itens.Any(i => i.Quantidade <= 0) || dados.Itens.Select(i => i.ItemDeVendaId).Distinct().Count() != dados.Itens.Count)
        {
            return Invalido("itens", "Escolha o que voltou, sem repetir item.");
        }

        var troca = dados.Troca ?? [];
        var pagamentos = dados.Pagamentos ?? [];
        if (troca.Any(i => i.Quantidade <= 0 || i.Desconto < 0 || i.PrecoUnitario < 0))
        {
            return Invalido("troca", "Confira as quantidades e os valores da troca.");
        }

        var hoje = RelogioDoBrasil.Hoje(relogio);
        var data = dados.Data ?? hoje;

        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlAsync($"SELECT 1 FROM vendas WHERE id = {vendaId} FOR UPDATE", ct);

        var venda = await db.Vendas.AsNoTracking().Include(v => v.Itens).FirstOrDefaultAsync(v => v.Id == vendaId, ct);
        if (venda is null)
        {
            return ResultadoDeVenda.NaoEncontrado<VendaDto>();
        }

        if (venda.Status == StatusDaVenda.Cancelada)
        {
            return ResultadoDeVenda.NaoPermitido<VendaDto>("A venda está cancelada.");
        }

        if (data > hoje || data < venda.Data)
        {
            return Invalido("data", "A devolução fica entre a data da venda e hoje.");
        }

        var anteriores = await db.DevolucoesDeVenda.AsNoTracking().Include(d => d.Itens).Where(d => d.VendaId == vendaId).ToListAsync(ct);
        var jaVoltou = anteriores.SelectMany(d => d.Itens).GroupBy(i => i.ItemDeVendaId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantidade));

        var devolucao = new DevolucaoDeVenda { VendaId = vendaId, Data = data, Motivo = Texto.Limitar(motivo, 300) };
        var voltam = new List<(ItemDeVenda Item, int Quantidade)>();
        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var pedido = dados.Itens[i];
            var item = venda.Itens.FirstOrDefault(x => x.Id == pedido.ItemDeVendaId);
            if (item is null)
            {
                return Invalido($"itens[{i}].itemDeVendaId", "O item não é desta venda.");
            }

            var antes = jaVoltou.GetValueOrDefault(item.Id);
            if (antes + pedido.Quantidade > item.Quantidade)
            {
                return Invalido($"itens[{i}].quantidade", $"Passa do que dá para devolver: {item.Quantidade - antes}.");
            }

            var valor = ValorDasPrimeiras(venda, item, antes + pedido.Quantidade) - ValorDasPrimeiras(venda, item, antes);
            devolucao.Itens.Add(new ItemDeDevolucao { DevolucaoId = devolucao.Id, ItemDeVendaId = item.Id, Quantidade = pedido.Quantidade, Valor = valor });
            voltam.Add((item, pedido.Quantidade));
        }

        // Voltando tudo, o valor fecha com o total da venda, sem sobra de arredondamento.
        var restante = venda.Total - anteriores.Sum(d => d.ValorDasPecas);
        var voltouTudo = venda.Itens.All(i => jaVoltou.GetValueOrDefault(i.Id) + voltam.Where(v => v.Item.Id == i.Id).Sum(v => v.Quantidade) == i.Quantidade);
        devolucao.ValorDasPecas = voltouTudo ? restante : Math.Min(devolucao.Itens.Sum(i => i.Valor), restante);

        var precos = await PrecosAsync(troca, venda.TipoDePreco, ct);
        if (precos is null)
        {
            return Invalido("troca", "Há produto ou tamanho que não existe.");
        }

        var itensDaTroca = troca.Select(i => new ItemDeVendaDeDocumento(i.SkuId, i.Quantidade, i.PrecoUnitario ?? precos[i.SkuId], i.Desconto, OrigemDoItem.Estoque, null)).ToList();
        var totalDaTroca = itensDaTroca.Sum(i => Arredondar(i.Quantidade * i.PrecoUnitario!.Value) - i.Desconto);
        var coberto = Math.Min(devolucao.ValorDasPecas, totalDaTroca);
        var aPagar = totalDaTroca - coberto;
        if (pagamentos.Sum(p => p.Valor) != aPagar)
        {
            return Invalido("pagamentos", aPagar > 0 ? $"Falta receber a diferença da troca: R$ {aPagar:0.00}." : "Não há diferença a receber.");
        }

        devolucao.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Devolucao, ct);
        var referencia = $"{Referencia.Formatar(TipoDeNumeracao.Devolucao.PrefixoPadrao(), devolucao.Numero)} da venda {Referencia.Formatar(TipoDeNumeracao.Venda.PrefixoPadrao(), venda.Numero)}";

        if (await VoltarPecasAsync(vendaId, voltam, dados.VoltarParaEncomenda, referencia, ct) is { } recusa)
        {
            return recusa;
        }

        var aDevolver = devolucao.ValorDasPecas - coberto;
        if (aDevolver > 0)
        {
            var abatimento = await receber.AbaterDaOrigemAsync(Venda.OrigemDosTitulos, vendaId, aDevolver, ct);
            if (!abatimento.Sucesso)
            {
                return ResultadoDeVenda.Conflito<VendaDto>();
            }

            devolucao.ValorAbatido = abatimento.Valor;
            devolucao.ValorEstornado = aDevolver - abatimento.Valor;
        }

        if (devolucao.ValorEstornado > 0)
        {
            if (dados.ContaBancariaId is not { } conta)
            {
                return Invalido("contaBancariaId", $"Escolha de qual conta saem os R$ {devolucao.ValorEstornado:0.00} devolvidos.");
            }

            var saida = await extrato.LancarDevolucaoAsync(conta, data, devolucao.ValorEstornado, $"Devolução {referencia}", devolucao.Id, ct);
            if (!saida.Sucesso)
            {
                return Invalido("contaBancariaId", saida.Mensagem!);
            }

            devolucao.ContaBancariaId = conta;
        }

        if (itensDaTroca.Count > 0)
        {
            var origem = venda.Origem == OrigemDaVenda.WhatsApp ? OrigemDaVenda.WhatsApp : OrigemDaVenda.Balcao;
            var nova = await registrador.RegistrarAsync(
                new VendaDeDocumento(venda.ClienteId, venda.RevendedorId, data, origem, venda.TipoDePreco, itensDaTroca, 0m, pagamentos, null, $"Troca: {referencia}", coberto),
                ct);
            if (!nova.Sucesso)
            {
                return nova;
            }

            devolucao.VendaDeTrocaId = nova.Valor!.Id;
        }

        try
        {
            db.DevolucoesDeVenda.Add(devolucao);
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeVenda.Conflito<VendaDto>();
        }

        db.ChangeTracker.Clear();
        return await vendas.ObterAsync(vendaId, ct);
    }

    private async Task<ResultadoDeVenda<VendaDto>?> VoltarPecasAsync(Guid vendaId, List<(ItemDeVenda Item, int Quantidade)> voltam, bool voltarParaEncomenda, string referencia, CancellationToken ct)
    {
        var doEstoque = await estoque.AplicarAsync(
            [.. voltam.Where(v => v.Item.Origem == OrigemDoItem.Estoque).Select(v => new MovimentoDeSku(v.Item.SkuId!.Value, TipoDeMovimentacao.Devolucao, v.Quantidade))],
            Venda.OrigemDosTitulos,
            vendaId,
            $"Devolução {referencia}",
            ExigenciaDeSaldo.Nenhuma,
            ct);
        if (!doEstoque.Sucesso)
        {
            return ResultadoDeVenda.Conflito<VendaDto>();
        }

        foreach (var grupo in voltam.Where(v => v.Item.Origem != OrigemDoItem.Estoque).GroupBy(v => v.Item.Origem))
        {
            var origem = origens.FirstOrDefault(o => o.Origem == grupo.Key);
            if (origem is null)
            {
                return ResultadoDeVenda.NaoPermitido<VendaDto>($"Não há como devolver as peças de {grupo.Key}.");
            }

            var feito = grupo.Key == OrigemDoItem.Encomenda && voltarParaEncomenda
                ? await origem.DesfazerAsync(vendaId, [.. grupo.Select(v => (v.Item.OrigemItemId!.Value, v.Quantidade))], ct)
                : await origem.DevolverAoEstoqueAsync(vendaId, [.. grupo.Select(v => (v.Item.OrigemItemId!.Value, v.Item.SkuId, v.Quantidade))], ct);
            if (!feito.Sucesso)
            {
                return feito.Falha == FalhaDeVenda.Conflito ? ResultadoDeVenda.Conflito<VendaDto>() : ResultadoDeVenda.NaoPermitido<VendaDto>(feito.Mensagem!);
            }
        }

        return null;
    }

    /// <summary>O preço de tabela de cada SKU da troca; nulo se algum não existe.</summary>
    private async Task<Dictionary<Guid, decimal>?> PrecosAsync(IReadOnlyList<ItemDeVendaRequest> troca, TipoDePreco tipo, CancellationToken ct)
    {
        var ids = troca.Select(i => i.SkuId).Distinct().ToList();
        var precos = await db.Skus.AsNoTracking()
            .Where(s => ids.Contains(s.Id))
            .Select(s => new
            {
                s.Id,
                PrecoVarejo = s.Produto.PrecoPorTamanho && s.PrecoVarejo != null ? s.PrecoVarejo.Value : s.Produto.PrecoVarejo,
                PrecoAtacado = s.Produto.PrecoPorTamanho && s.PrecoAtacado != null ? s.PrecoAtacado.Value : s.Produto.PrecoAtacado,
            })
            .ToDictionaryAsync(s => s.Id, s => tipo == TipoDePreco.Atacado ? s.PrecoAtacado : s.PrecoVarejo, ct);
        return precos.Count == ids.Count ? precos : null;
    }

    /// <summary>Quanto valeram na venda as primeiras <paramref name="quantidade"/> peças do item, com o desconto da venda repartido.</summary>
    private static decimal ValorDasPrimeiras(Venda venda, ItemDeVenda item, int quantidade) =>
        venda.Subtotal == 0 ? 0 : Arredondar(item.Total * quantidade / item.Quantidade * (venda.Total / venda.Subtotal));

    private static decimal Arredondar(decimal valor) => Math.Round(valor, 2, MidpointRounding.AwayFromZero);

    private static ResultadoDeVenda<VendaDto> Invalido(string campo, string mensagem) => ResultadoDeVenda.Invalido<VendaDto>(campo, mensagem);
}
