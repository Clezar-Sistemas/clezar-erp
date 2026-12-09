using ClezarERP.Application.CargaInicial;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.CargaInicial;

/// <summary>
/// As fichas abertas: uma linha por tamanho, juntando por revendedor e data de envio. As peças já estão com o revendedor, fora do estoque
/// contado: por isso entram antes de sair na ficha, e o saldo termina como estava.
/// </summary>
public sealed class CargaDeFichas(ClezarDbContext db, IFichaService fichas, IMovimentadorDeEstoque estoque) : ICargaDePlanilha
{
    public TipoDeCarga Tipo => TipoDeCarga.Fichas;

    public IReadOnlyList<string> Obrigatorias => ["revendedor", "data_envio", "referencia", "tamanho", "quantidade"];

    public IReadOnlyList<string> Opcionais => ["prazo_acerto", "comissao", "observacao"];

    private sealed record Peca(LinhaDeCarga Linha, Guid RevendedorId, DateOnly Envio, Guid SkuId, int Quantidade);

    public async Task<int> ImportarAsync(IReadOnlyList<LinhaDeCarga> linhas, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(linhas);
        var revendedores = await IndicePorNome.CarregarAsync(db.Revendedores.AsNoTracking().Select(r => new ItemNomeado(r.Id, r.Nome)), ct);
        var comissoes = await db.Revendedores.AsNoTracking().Select(r => new { r.Id, r.ComissaoPadrao }).ToDictionaryAsync(r => r.Id, r => r.ComissaoPadrao, ct);
        var skus = await IndiceDeSkus.CarregarAsync(db, linhas.Select(l => l.Texto("referencia")).OfType<string>(), ct);

        var pecas = new List<Peca>();
        foreach (var linha in linhas)
        {
            var nome = linha.Obrigatorio("revendedor");
            var revendedor = nome is null ? null : revendedores.Achar(linha, "revendedor", nome, "revendedor");
            var envio = linha.DataObrigatoria("data_envio");
            var sku = skus.Achar(linha);
            var quantidade = linha.Quantidade("quantidade");
            if (revendedor is not null && envio is not null && sku is not null && quantidade is not null)
            {
                pecas.Add(new Peca(linha, revendedor.Value, envio.Value, sku.Value, quantidade.Value));
            }
        }

        var criadas = 0;
        foreach (var ficha in pecas.GroupBy(p => (p.RevendedorId, p.Envio)))
        {
            // Prazo, comissão e observação valem para a ficha: vêm da primeira linha dela.
            var primeira = ficha.First().Linha;
            var itens = ficha.GroupBy(p => p.SkuId).Select(g => new ItemDeFichaRequest(g.Key, g.Sum(p => p.Quantidade))).ToList();
            var prazo = primeira.Data("prazo_acerto");
            var comissao = primeira.Valor("comissao") ?? comissoes.GetValueOrDefault(ficha.Key.RevendedorId) ?? 0m;

            var entrada = await estoque.AplicarAsync(
                [.. itens.Select(i => new MovimentoDeSku(i.SkuId, TipoDeMovimentacao.Entrada, i.Quantidade))], "CargaInicial", Guid.CreateVersion7(), "Carga inicial: peças com o revendedor", ExigenciaDeSaldo.Nenhuma, ct);
            db.ChangeTracker.Clear();
            if (!entrada.Sucesso)
            {
                primeira.Erro(null, "As peças desta ficha não puderam entrar no estoque.");
                continue;
            }

            var resultado = await fichas.RegistrarAsync(new FichaRequest(ficha.Key.RevendedorId, ficha.Key.Envio, prazo, comissao, itens, primeira.Texto("observacao")), ct);
            if (resultado.Sucesso)
            {
                criadas++;
            }
            else
            {
                primeira.Erro(resultado.Campo, resultado.Mensagem ?? "A ficha não pôde ser criada.");
            }

            db.ChangeTracker.Clear();
        }

        return criadas;
    }
}
