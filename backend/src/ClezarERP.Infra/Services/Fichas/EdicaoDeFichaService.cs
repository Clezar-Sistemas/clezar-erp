using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Fichas.Registros;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Fichas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Fichas;

/// <summary>Corrige uma ficha ainda sem acerto. Estoque e ficha mudam numa transação só.</summary>
public sealed class EdicaoDeFichaService(
    ClezarDbContext db,
    IMovimentadorDeEstoque estoque,
    IConfiguracaoDeVendasService configuracao,
    IFichaService fichas,
    TimeProvider relogio) : IEdicaoDeFichaService
{
    public async Task<ResultadoDeFicha<FichaDto>> EditarAsync(Guid id, EdicaoDeFichaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var remessa = new FichaRequest(dados.RevendedorId, dados.DataDeEnvio, dados.PrazoDeAcerto, dados.ComissaoPercentual, dados.Itens, dados.Observacao);
        if (ValidacaoDaFicha.Remessa(remessa, RelogioDoBrasil.Hoje(relogio)) is { } invalida)
        {
            return ResultadoDeFicha.Invalido<FichaDto>(invalida.Campo, invalida.Mensagem);
        }

        var atual = await db.Fichas.AsNoTracking().Include(f => f.Itens).FirstOrDefaultAsync(f => f.Id == id, ct);
        if (atual is null)
        {
            return ResultadoDeFicha.NaoEncontrado<FichaDto>();
        }

        if (atual.Status != StatusDaFicha.Aberta || await db.AcertosDeFicha.AnyAsync(a => a.FichaId == id, ct))
        {
            return ResultadoDeFicha.NaoPermitido<FichaDto>("Só se edita a ficha aberta, sem acerto.");
        }

        if (atual.Version != dados.Versao)
        {
            return ResultadoDeFicha.Conflito<FichaDto>();
        }

        if (atual.RevendedorId != dados.RevendedorId && !await db.Revendedores.AnyAsync(r => r.Id == dados.RevendedorId && r.Ativo, ct))
        {
            return ResultadoDeFicha.Invalido<FichaDto>("revendedorId", "O revendedor não foi encontrado ou está desativado.");
        }

        var trocouDeRevendedor = atual.RevendedorId != dados.RevendedorId;
        var desejadas = dados.Itens.GroupBy(i => i.SkuId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantidade));
        var enviadas = atual.Itens.GroupBy(i => i.SkuId).ToDictionary(g => g.Key, g => g.Sum(i => i.Enviada));
        var ids = desejadas.Keys.Union(enviadas.Keys).ToList();
        var skus = await db.Skus.AsNoTracking().Include(s => s.Produto).Include(s => s.Tamanho).Where(s => ids.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (desejadas.Keys.Any(k => !skus.ContainsKey(k)))
        {
            return ResultadoDeFicha.Invalido<FichaDto>("itens", "Há produto ou tamanho que não existe.");
        }

        if (desejadas.Keys.Where(k => !enviadas.ContainsKey(k)).Select(k => skus[k]).FirstOrDefault(s => !s.Produto.Ativo) is { } desativado)
        {
            return ResultadoDeFicha.Invalido<FichaDto>("itens", $"O produto {desativado.Produto.Referencia} está desativado.");
        }

        var saidas = new List<MovimentoDeSku>();
        var voltas = new List<MovimentoDeSku>();
        foreach (var sku in ids)
        {
            var diferenca = desejadas.GetValueOrDefault(sku) - enviadas.GetValueOrDefault(sku);
            if (diferenca > 0)
            {
                saidas.Add(new MovimentoDeSku(sku, TipoDeMovimentacao.Saida, diferenca));
            }
            else if (diferenca < 0)
            {
                voltas.Add(new MovimentoDeSku(sku, TipoDeMovimentacao.Devolucao, -diferenca));
            }
        }

        var observacao = $"Edição da ficha {Referencia.Formatar(TipoDeNumeracao.Ficha.PrefixoPadrao(), atual.Numero)}";
        var semEstoque = (await configuracao.ObterAsync(ct)).PermitirVendaSemEstoque;
        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        if (trocouDeRevendedor && await FichaAtivaDoRevendedor.BuscarAsync(db, dados.RevendedorId, [id], ct) is { } ativa)
        {
            return ResultadoDeFicha.NaoPermitido<FichaDto>(FichaAtivaDoRevendedor.Recusa(ativa));
        }

        foreach (var (movimentos, exigencia) in new[] { (voltas, ExigenciaDeSaldo.Nenhuma), (saidas, semEstoque ? ExigenciaDeSaldo.Nenhuma : ExigenciaDeSaldo.Disponivel) })
        {
            if (movimentos.Count == 0)
            {
                continue;
            }

            var lote = await estoque.AplicarAsync(movimentos, FichaService.Origem, id, observacao, exigencia, ct);
            if (!lote.Sucesso)
            {
                return lote.Falha == FalhaDeLote.Conflito
                    ? ResultadoDeFicha.Conflito<FichaDto>()
                    : ResultadoDeFicha.NaoPermitido<FichaDto>("Sem saldo: " + string.Join("; ", lote.SemSaldo.Select(s => s.Descrever($"{skus[s.SkuId].Produto.Referencia} {skus[s.SkuId].Tamanho.Nome}"))) + ".");
            }
        }

        try
        {
            var ficha = await db.Fichas.Include(f => f.Itens).FirstAsync(f => f.Id == id, ct);
            ficha.RevendedorId = dados.RevendedorId;
            ficha.DataDeEnvio = dados.DataDeEnvio;
            ficha.PrazoDeAcerto = dados.PrazoDeAcerto;
            ficha.ComissaoPercentual = dados.ComissaoPercentual;
            ficha.Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim();
            // Mesmo que só os itens mudem, a ficha muda de versão: quem estava editando junto fica sabendo.
            db.Entry(ficha).Property(f => f.Observacao).IsModified = true;

            // A ficha que nasceu de um acerto pode ter o mesmo SKU em duas linhas (o que ficou, no preço antigo, e o que foi levado a mais).
            var porSku = ficha.Itens.OrderBy(i => i.Ordem).GroupBy(i => i.SkuId).ToDictionary(g => g.Key, g => g.ToList());
            var ordem = 1;
            foreach (var (sku, quantidade) in desejadas)
            {
                if (!porSku.TryGetValue(sku, out var linhas))
                {
                    db.ItensDeFicha.Add(new ItemDeFicha { FichaId = id, Ordem = ordem++, SkuId = sku, Enviada = quantidade, PrecoUnitario = skus[sku].PrecoAtacadoEfetivo });
                    continue;
                }

                // A diferença entra ou sai pela linha mais nova: as anteriores guardam o preço com que foram enviadas.
                var resto = quantidade;
                for (var i = 0; i < linhas.Count; i++)
                {
                    var daLinha = i == linhas.Count - 1 ? resto : Math.Min(linhas[i].Enviada, resto);
                    resto -= daLinha;
                    if (daLinha == 0)
                    {
                        db.ItensDeFicha.Remove(linhas[i]);
                        continue;
                    }

                    linhas[i].Enviada = daLinha;
                    linhas[i].Ordem = ordem++;
                }
            }

            db.ItensDeFicha.RemoveRange(porSku.Where(p => !desejadas.ContainsKey(p.Key)).SelectMany(p => p.Value));
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeFicha.Conflito<FichaDto>();
        }

        db.ChangeTracker.Clear();
        return await fichas.ObterAsync(id, ct);
    }
}
