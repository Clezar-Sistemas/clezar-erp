using ClezarERP.Application.CargaInicial;
using ClezarERP.Application.Encomendas.Registros;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>
/// As encomendas ainda não entregues: uma linha por tamanho, juntando por cliente e data do pedido. O sinal já recebido entra como na tela
/// (pelo meio de pagamento informado, na data do pedido) e o restante vira conta a receber.
/// </summary>
public sealed class CargaDeEncomendas(ClezarDbContext db, IEncomendaService encomendas) : ICargaDePlanilha
{
    public TipoDeCarga Tipo => TipoDeCarga.Encomendas;

    public IReadOnlyList<string> Obrigatorias => ["cliente", "data_pedido", "previsao", "referencia", "tamanho", "quantidade"];

    public IReadOnlyList<string> Opcionais => ["preco", "sinal", "meio_do_sinal", "observacao"];

    private sealed record Peca(LinhaDeCarga Linha, Guid ClienteId, DateOnly Pedido, Guid SkuId, int Quantidade, decimal? Preco);

    public async Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(linhas);
        var clientes = await IndicePorNome.CarregarAsync(db.Clientes.AsNoTracking().Select(c => new ItemNomeado(c.Id, c.Nome)), ct);
        var meios = await IndicePorNome.CarregarAsync(db.MeiosDePagamento.AsNoTracking().Select(m => new ItemNomeado(m.Id, m.Nome)), ct);
        var skus = await IndiceDeSkus.CarregarAsync(db, linhas.Select(l => l.Texto("referencia")).OfType<string>(), ct);

        var pecas = new List<Peca>();
        foreach (var linha in linhas)
        {
            var nome = linha.Obrigatorio("cliente");
            var cliente = nome is null ? null : clientes.Achar(linha, "cliente", nome, "cliente");
            var pedido = linha.DataObrigatoria("data_pedido");
            var sku = skus.Achar(linha);
            var quantidade = linha.Quantidade("quantidade");
            var preco = linha.Valor("preco");
            if (cliente is not null && pedido is not null && sku is not null && quantidade is not null)
            {
                pecas.Add(new Peca(linha, cliente.Value, pedido.Value, sku.Value, quantidade.Value, preco));
            }
        }

        var criadas = 0;
        foreach (var encomenda in pecas.GroupBy(p => (p.ClienteId, p.Pedido)))
        {
            // Previsão, sinal e observação valem para a encomenda: vêm da primeira linha dela.
            var primeira = encomenda.First().Linha;
            var previsao = primeira.DataObrigatoria("previsao");
            var sinal = primeira.Valor("sinal") ?? 0m;
            var pagamentos = new List<PagamentoDaVendaRequest>();
            if (sinal > 0)
            {
                var meio = primeira.Obrigatorio("meio_do_sinal");
                if (meio is null || meios.Achar(primeira, "meio_do_sinal", meio, "meio de pagamento") is not { } meioId)
                {
                    continue;
                }

                pagamentos.Add(new PagamentoDaVendaRequest(meioId, sinal, 1, null, null));
            }

            if (previsao is null)
            {
                continue;
            }

            var itens = encomenda.GroupBy(p => p.SkuId).Select(g => new ItemDeEncomendaRequest(g.Key, g.Sum(p => p.Quantidade), g.First().Preco)).ToList();
            var resultado = await encomendas.RegistrarAsync(new EncomendaRequest(encomenda.Key.ClienteId, encomenda.Key.Pedido, previsao.Value, itens, pagamentos, null, primeira.Texto("observacao")), ct);
            if (resultado.Sucesso)
            {
                criadas++;
            }
            else
            {
                primeira.Erro(resultado.Campo, resultado.Mensagem ?? "A encomenda não pôde ser criada.");
            }

            db.ChangeTracker.Clear();
        }

        return criadas;
    }
}
