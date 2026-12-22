using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Estoque.Imagens;
using ClezarERP.Application.Estoque.Movimentacoes;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Application.Vendas.Configuracao;
using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using ClezarERP.Infra.Services.Estoque;
using ClezarERP.Infra.Services.Financeiro;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>
/// Registra e cancela vendas. O número, os itens, a saída de estoque, as contas a receber e o recebimento na hora (dinheiro e PIX) saem
/// numa transação só: se qualquer parte é recusada (sem saldo, meio sem conta, parcelas que não valem), nada é gravado e o número VEN não
/// deixa buraco. Não há edição: cancela e refaz. Cancelar devolve cada peça ao estoque, estorna o que foi recebido na hora e cancela o
/// que estava a receber; se algo foi recebido depois (à mão ou pela conciliação), recusa até estornar.
/// </summary>
public sealed class VendaService(
    ClezarDbContext db,
    INumeracao numeracao,
    IMovimentadorDeEstoque estoque,
    IContaReceberService receber,
    IConfiguracaoDeVendasService configuracao,
    IEstoqueService saldos,
    IEnumerable<IOrigemDosItensDeVenda> origens,
    IArmazenamentoDeImagens armazenamento,
    TimeProvider relogio) : IVendaService, IRegistradorDeVendaDeDocumento
{
    private const int MaximoDeProdutosNaBusca = 30;

    private static readonly MapaDeListagem<Venda> Mapa = new MapaDeListagem<Venda>(v => v.Id)
        .Busca(v => v.Cliente!.Nome, v => v.Revendedor!.Nome)
        .Ordenavel("data", v => v.Data)
        .Ordenavel("numero", v => v.Numero, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("pessoa", v => v.Cliente != null ? v.Cliente.Nome : v.Revendedor != null ? v.Revendedor.Nome : "")
        .Ordenavel("total", v => v.Total)
        .Ordenavel("status", v => v.Status)
        .FiltroIgual("status", v => v.Status, texto => (Enum.TryParse<StatusDaVenda>(texto, true, out var status), status))
        .FiltroIgual("origem", v => v.Origem, texto => (Enum.TryParse<OrigemDaVenda>(texto, true, out var origem), origem))
        .FiltroIgual("clienteId", v => v.ClienteId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
        .FiltroIgual("revendedorId", v => v.RevendedorId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
        .Filtro("data", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("data", texto);
            return v => (de == null || v.Data >= de) && (ate == null || v.Data <= ate);
        });

    /// <summary>A busca da lista e dos totais: além do texto, aceita o número da venda ou o da encomenda entregue.</summary>
    private async Task<(IQueryable<Venda> Origem, ParametrosDeListagem Parametros)> BuscarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await VendasDaEncomenda.AplicarAsync(db, db.Vendas.AsNoTracking(), parametros, ct);
        return await BuscaPorNumero.AplicarAsync(origem, ajustados, TipoDeNumeracao.Venda, ct);
    }

    public async Task<PaginaDeResultado<VendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await BuscarAsync(parametros, ct);
        var pagina = await origem.ListarAsync(
            Mapa,
            ajustados,
            v => new VendaResumoDto(
                v.Id,
                v.Numero,
                "",
                v.Data,
                v.ClienteId,
                v.RevendedorId,
                v.Cliente != null ? v.Cliente.Nome : v.Revendedor != null ? v.Revendedor.Nome : "Consumidor final",
                v.Origem,
                v.Itens.Sum(i => i.Quantidade),
                v.Total,
                v.Status,
                new List<DocumentoDaVendaDto>()),
            ct);

        // A referência (VEN-000001) é só apresentação: monta-se depois da consulta, como nas contas.
        var documentos = await DocumentosDasVendas.ObterAsync(db, [.. pagina.Itens.Select(v => v.Id)], ct);
        return new PaginaDeResultado<VendaResumoDto>([.. pagina.Itens.Select(v => v with { Referencia = Referenciar(v.Numero), Documentos = [.. documentos[v.Id]] })], pagina.Total);
    }

    public async Task<TotaisDeVendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await BuscarAsync(parametros, ct);
        var filtradas = origem.Filtrar(Mapa, ajustados);

        // Uma consulta por total: cada uma é uma soma simples no banco.
        var geradas = filtradas.Where(v => v.Status == StatusDaVenda.Gerada);
        var canceladas = filtradas.Where(v => v.Status == StatusDaVenda.Cancelada);
        // O que voltou sai do vendido: na troca, a peça nova já conta na venda dela.
        var devolucoes = db.DevolucoesDeVenda.Where(d => geradas.Any(v => v.Id == d.VendaId));
        var valorDevolvido = await devolucoes.SumAsync(d => (decimal?)d.ValorDasPecas, ct) ?? 0m;
        var pecasDevolvidas = await devolucoes.SumAsync(d => (int?)d.Itens.Sum(i => i.Quantidade), ct) ?? 0;
        return new TotaisDeVendasDto(
            (await geradas.SumAsync(v => (decimal?)v.Total, ct) ?? 0m) - valorDevolvido,
            await geradas.CountAsync(ct),
            (await geradas.SumAsync(v => (int?)v.Itens.Sum(i => i.Quantidade), ct) ?? 0) - pecasDevolvidas,
            await canceladas.SumAsync(v => (decimal?)v.Total, ct) ?? 0m,
            await canceladas.CountAsync(ct));
    }

    public async Task<ResultadoDeVenda<IReadOnlyList<ContaReceberDto>>> TitulosAsync(Guid id, CancellationToken ct) =>
        await db.Vendas.AnyAsync(v => v.Id == id, ct)
            ? ResultadoDeVenda.Ok(await receber.RastrearDaOrigemAsync(Venda.OrigemDosTitulos, id, ct))
            : ResultadoDeVenda.NaoEncontrado<IReadOnlyList<ContaReceberDto>>();

    public async Task<ResultadoDeVenda<VendaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var venda = await db.Vendas.AsNoTracking()
            .Include(v => v.Cliente)
            .Include(v => v.Revendedor)
            .Include(v => v.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Produto)
            .Include(v => v.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s!.Tamanho)
            .AsSplitQuery()
            .FirstOrDefaultAsync(v => v.Id == id, ct);
        if (venda is null)
        {
            return ResultadoDeVenda.NaoEncontrado<VendaDto>();
        }

        var titulos = await db.ContasAReceber.AsNoTracking()
            .Include(t => t.MeioDePagamento)
            .Include(t => t.Operadora)
            .Include(t => t.Baixas)
            .Where(t => t.OrigemTipo == Venda.OrigemDosTitulos && t.OrigemId == id)
            .OrderBy(t => t.Numero)
            .ToListAsync(ct);

        var fotos = await FotosPrincipais.DosProdutosAsync(db, armazenamento, venda.Itens.Where(i => i.Sku != null).Select(i => i.Sku!.ProdutoId), ct);
        return ResultadoDeVenda.Ok(Mapear(venda, titulos, await DevolucoesAsync(id, ct), fotos));
    }

    private async Task<List<(DevolucaoDeVenda Devolucao, long? NumeroDaTroca)>> DevolucoesAsync(Guid vendaId, CancellationToken ct)
    {
        var devolucoes = await db.DevolucoesDeVenda.AsNoTracking()
            .Include(d => d.Itens)
            .Where(d => d.VendaId == vendaId)
            .OrderBy(d => d.Numero)
            .Select(d => new { Devolucao = d, NumeroDaTroca = db.Vendas.Where(v => v.Id == d.VendaDeTrocaId).Select(v => (long?)v.Numero).FirstOrDefault() })
            .ToListAsync(ct);
        return [.. devolucoes.Select(d => (d.Devolucao, d.NumeroDaTroca))];
    }

    public async Task<ResultadoDeVenda<VendaDto>> RegistrarAsync(VendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (ValidacaoDeVenda.Validar(dados) is { } invalida)
        {
            return ResultadoDeVenda.Invalido<VendaDto>(invalida.Campo, invalida.Mensagem);
        }

        if (dados.Data > RelogioDoBrasil.Hoje(relogio))
        {
            return ResultadoDeVenda.Invalido<VendaDto>("data", "A data da venda não pode ser no futuro.");
        }

        var documento = new VendaDeDocumento(
            dados.ClienteId,
            null,
            dados.Data,
            dados.Origem,
            dados.TipoDePreco,
            [.. dados.Itens.Select(i => new ItemDeVendaDeDocumento(i.SkuId, i.Quantidade, i.PrecoUnitario, i.Desconto, OrigemDoItem.Estoque, null))],
            dados.Desconto,
            dados.Pagamentos,
            null,
            dados.Observacao);

        // Sem Commit, sair daqui desfaz tudo: o número, o estoque, as contas e a venda.
        await using var transacao = await db.Database.BeginTransactionAsync(ct);
        var resultado = await RegistrarNaTransacaoAsync(documento, pagamentoIntegral: true, ct);
        if (!resultado.Sucesso)
        {
            return resultado;
        }

        await transacao.CommitAsync(ct);
        db.ChangeTracker.Clear();
        return resultado;
    }

    Task<ResultadoDeVenda<VendaDto>> IRegistradorDeVendaDeDocumento.RegistrarAsync(VendaDeDocumento dados, CancellationToken ct) =>
        RegistrarNaTransacaoAsync(dados, pagamentoIntegral: false, ct);

    /// <summary>
    /// O registro da venda, dentro da transação de quem chama (a venda de balcão ou o documento que a gera). Com <paramref name="pagamentoIntegral"/>,
    /// os pagamentos fecham o total; sem ele, o que não foi pago vira uma conta a receber da pessoa.
    /// </summary>
    private async Task<ResultadoDeVenda<VendaDto>> RegistrarNaTransacaoAsync(VendaDeDocumento dados, bool pagamentoIntegral, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("A venda precisa ser registrada dentro da transação que grava o documento.");
        }

        if (dados.ClienteId is not null && dados.RevendedorId is not null)
        {
            return ResultadoDeVenda.Invalido<VendaDto>("clienteId", "A venda é de um cliente ou de um revendedor, não dos dois.");
        }

        if (dados.ClienteId is { } clienteId && !await db.Clientes.AnyAsync(c => c.Id == clienteId && c.Ativo, ct))
        {
            return ResultadoDeVenda.Invalido<VendaDto>("clienteId", "O cliente não foi encontrado ou está desativado.");
        }

        if (dados.RevendedorId is { } revendedorId && !await db.Revendedores.AnyAsync(r => r.Id == revendedorId && r.Ativo, ct))
        {
            return ResultadoDeVenda.Invalido<VendaDto>("revendedorId", "O revendedor não foi encontrado ou está desativado.");
        }

        var skuIds = dados.Itens.Where(i => i.SkuId is not null).Select(i => i.SkuId!.Value).Distinct().ToList();
        var skus = await db.Skus.AsNoTracking().Include(s => s.Produto).Include(s => s.Tamanho).Where(s => skuIds.Contains(s.Id)).ToDictionaryAsync(s => s.Id, ct);
        if (skus.Count != skuIds.Count)
        {
            return ResultadoDeVenda.Invalido<VendaDto>("itens", "Há produto ou tamanho que não existe.");
        }

        if (skus.Values.FirstOrDefault(s => !s.Produto.Ativo && dados.Itens.Any(i => i.SkuId == s.Id && i.Origem == OrigemDoItem.Estoque)) is { } desativado)
        {
            return ResultadoDeVenda.Invalido<VendaDto>("itens", $"O produto {desativado.Produto.Referencia} está desativado.");
        }

        var meioIds = dados.Pagamentos.Select(p => p.MeioDePagamentoId).Distinct().ToList();
        var meios = await db.MeiosDePagamento.AsNoTracking().Where(m => meioIds.Contains(m.Id)).ToDictionaryAsync(m => m.Id, ct);
        if (RecebimentoDoDocumento.ConferirMeios(dados.Pagamentos, meios, aceitaTaxaDoCliente: true) is { } meioInvalido)
        {
            return ResultadoDeVenda.Invalido<VendaDto>(meioInvalido.Campo, meioInvalido.Mensagem);
        }

        var venda = Montar(dados, skus);
        if (ConferirTotais(dados, venda, pagamentoIntegral) is { } totalInvalido)
        {
            return ResultadoDeVenda.Invalido<VendaDto>(totalInvalido.Campo, totalInvalido.Mensagem);
        }

        venda.Numero = await numeracao.ProximoNumeroAsync(TipoDeNumeracao.Venda, ct);
        var referencia = Referenciar(venda.Numero);

        // Só a peça que sai do estoque dá saída: a da ficha e a da encomenda já saíram quando foram enviadas e fabricadas.
        var politica = await configuracao.ObterAsync(ct);
        var lote = await estoque.AplicarAsync(
            [.. venda.Itens.Where(i => i.Origem == OrigemDoItem.Estoque).Select(i => new MovimentoDeSku(i.SkuId!.Value, TipoDeMovimentacao.Saida, i.Quantidade))],
            Venda.OrigemDosTitulos,
            venda.Id,
            $"Venda {referencia}",
            politica.PermitirVendaSemEstoque ? ExigenciaDeSaldo.Nenhuma : ExigenciaDeSaldo.Disponivel,
            ct);
        if (!lote.Sucesso)
        {
            return lote.Falha switch
            {
                FalhaDeLote.SaldoInsuficiente => ResultadoDeVenda.NaoPermitido<VendaDto>(MensagemDeSemSaldo(lote.SemSaldo, skus)),
                FalhaDeLote.Conflito => ResultadoDeVenda.Conflito<VendaDto>(),
                _ => ResultadoDeVenda.Invalido<VendaDto>("itens", "Há produto ou tamanho que não existe."),
            };
        }

        for (var i = 0; i < dados.Pagamentos.Count; i++)
        {
            var recusa = await RecebimentoDoDocumento.ReceberAsync(receber, dados.Pagamentos[i], i, meios[dados.Pagamentos[i].MeioDePagamentoId], dados.ClienteId, dados.RevendedorId, $"Venda {referencia}", venda.Data, venda.Observacao, Venda.OrigemDosTitulos, venda.Id, ct);
            if (recusa is not null)
            {
                return recusa.Falha == FalhaDeTitulo.Invalido
                    ? ResultadoDeVenda.Invalido<VendaDto>(recusa.Campo!, recusa.Mensagem)
                    : ResultadoDeVenda.NaoPermitido<VendaDto>(recusa.Mensagem);
            }
        }

        var resto = venda.Total - dados.Pagamentos.Sum(p => p.Valor) - dados.ValorJaCoberto;
        if (resto > 0)
        {
            var aReceber = await receber.CriarDeOrigemAsync(
                new ContaReceberRequest(dados.ClienteId, dados.RevendedorId, $"Venda {referencia}", resto, 1, venda.Data, dados.VencimentoDoRestante, null, null, null, venda.Observacao),
                Venda.OrigemDosTitulos,
                venda.Id,
                ct);
            if (!aReceber.Sucesso)
            {
                return aReceber.Falha == FalhaDeTitulo.Invalido
                    ? ResultadoDeVenda.Invalido<VendaDto>("vencimentoDoRestante", aReceber.Mensagem!)
                    : ResultadoDeVenda.NaoPermitido<VendaDto>(aReceber.Mensagem ?? "A conta a receber do que faltou pagar não pôde ser gerada.");
            }
        }

        db.Vendas.Add(venda);
        await db.SaveChangesAsync(ct);
        return await ObterAsync(venda.Id, ct);
    }

    public async Task<ResultadoDeVenda<VendaDto>> CancelarAsync(Guid id, CancelamentoDeVendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return ResultadoDeVenda.Invalido<VendaDto>("motivo", "Explique o motivo do cancelamento.");
        }

        var existente = await db.Vendas.AsNoTracking().Include(v => v.Itens).FirstOrDefaultAsync(v => v.Id == id, ct);
        if (existente is null)
        {
            return ResultadoDeVenda.NaoEncontrado<VendaDto>();
        }

        if (existente.Status == StatusDaVenda.Cancelada)
        {
            return ResultadoDeVenda.NaoPermitido<VendaDto>("A venda já está cancelada.");
        }

        if (await db.DevolucoesDeVenda.AnyAsync(d => d.VendaId == id || d.VendaDeTrocaId == id, ct))
        {
            return ResultadoDeVenda.NaoPermitido<VendaDto>("A venda tem devolução ou é uma troca: não se cancela. Use outra devolução.");
        }

        var porOrigem = existente.Itens.Where(i => i.Origem != OrigemDoItem.Estoque).GroupBy(i => i.Origem).ToList();
        if (porOrigem.FirstOrDefault(g => !origens.Any(o => o.Origem == g.Key)) is { } semTratamento)
        {
            return ResultadoDeVenda.NaoPermitido<VendaDto>($"Não há como devolver as peças de {semTratamento.Key}.");
        }

        var data = dados.Data ?? RelogioDoBrasil.Hoje(relogio);
        await using var transacao = await db.Database.BeginTransactionAsync(ct);

        var titulos = await receber.CancelarDeOrigemAsync(Venda.OrigemDosTitulos, id, data, motivo, ct);
        if (!titulos.Sucesso)
        {
            return titulos.Falha switch
            {
                FalhaDeTitulo.Conflito => ResultadoDeVenda.Conflito<VendaDto>(),
                FalhaDeTitulo.Invalido => ResultadoDeVenda.Invalido<VendaDto>(titulos.Campo!, titulos.Mensagem!),
                _ => ResultadoDeVenda.NaoPermitido<VendaDto>(titulos.Mensagem ?? "As contas a receber da venda não puderam ser canceladas."),
            };
        }

        var devolucao = await estoque.AplicarAsync(
            [.. existente.Itens.Where(i => i.Origem == OrigemDoItem.Estoque && i.SkuId != null).Select(i => new MovimentoDeSku(i.SkuId!.Value, TipoDeMovimentacao.Devolucao, i.Quantidade))],
            Venda.OrigemDosTitulos,
            id,
            $"Cancelamento da venda {Referenciar(existente.Numero)}",
            ExigenciaDeSaldo.Nenhuma,
            ct);
        if (!devolucao.Sucesso)
        {
            return devolucao.Falha == FalhaDeLote.Conflito
                ? ResultadoDeVenda.Conflito<VendaDto>()
                : ResultadoDeVenda.NaoPermitido<VendaDto>("Não foi possível devolver as peças ao estoque.");
        }

        // As peças de ficha e de encomenda voltam para a ficha e para a encomenda de onde saíram.
        foreach (var grupo in porOrigem)
        {
            var desfeito = await origens.First(o => o.Origem == grupo.Key).DesfazerAsync(id, [.. grupo.Select(i => (i.OrigemItemId!.Value, i.Quantidade))], ct);
            if (!desfeito.Sucesso)
            {
                return desfeito.Falha switch
                {
                    FalhaDeVenda.Conflito => ResultadoDeVenda.Conflito<VendaDto>(),
                    _ => ResultadoDeVenda.NaoPermitido<VendaDto>(desfeito.Mensagem ?? "Não foi possível devolver as peças à origem."),
                };
            }
        }

        try
        {
            var venda = await db.Vendas.FirstAsync(v => v.Id == id, ct);
            venda.Cancelar(data, Texto.Limitar(motivo, 300));
            await db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeVenda.Conflito<VendaDto>();
        }

        db.ChangeTracker.Clear();
        return await ObterAsync(id, ct);
    }

    public async Task<IReadOnlyList<ProdutoParaVendaDto>> ProdutosParaVendaAsync(string? busca, Guid? colecaoId, CancellationToken ct)
    {
        var pagina = await saldos.ListarSaldosAsync(new ParametrosDeListagem { Busca = busca, Tamanho = MaximoDeProdutosNaBusca, Filtro = colecaoId is null ? [] : [$"colecaoId:{colecaoId}"] }, ct);
        var ativos = pagina.Itens.Where(s => s.Ativo).ToList();
        var ids = ativos.Select(s => s.ProdutoId).ToList();
        var precos = await db.Produtos.AsNoTracking().Where(p => ids.Contains(p.Id)).Select(p => new { p.Id, p.PrecoVarejo, p.PrecoAtacado, p.ColecaoId }).ToDictionaryAsync(p => p.Id, ct);
        var skuIds = ativos.SelectMany(s => s.Tamanhos).Select(t => t.SkuId).ToList();
        var precosDosSkus = await db.Skus.AsNoTracking().Where(k => skuIds.Contains(k.Id))
            .Select(k => new { k.Id, Varejo = k.Produto.PrecoPorTamanho && k.PrecoVarejo != null ? k.PrecoVarejo.Value : k.Produto.PrecoVarejo, Atacado = k.Produto.PrecoPorTamanho && k.PrecoAtacado != null ? k.PrecoAtacado.Value : k.Produto.PrecoAtacado })
            .ToDictionaryAsync(k => k.Id, ct);

        return [.. ativos.Select(s => new ProdutoParaVendaDto(
            s.ProdutoId,
            s.Referencia,
            s.Produto,
            s.ImagemUrl,
            precos[s.ProdutoId].PrecoVarejo,
            precos[s.ProdutoId].PrecoAtacado,
            [.. s.Tamanhos.Select(t => new TamanhoParaVendaDto(t.SkuId, t.Tamanho, t.Quantidade, t.Reservado, precosDosSkus[t.SkuId].Varejo, precosDosSkus[t.SkuId].Atacado))],
            precos[s.ProdutoId].ColecaoId))];
    }

    /// <summary>Os pagamentos fecham com o total, sem crediário.</summary>
    private static (string Campo, string Mensagem)? ConferirTotais(VendaDeDocumento dados, Venda venda, bool pagamentoIntegral)
    {
        var item = venda.Itens.FirstOrDefault(i => i.Total < 0);
        if (item is not null)
        {
            return ($"itens[{item.Ordem - 1}].desconto", "O desconto do item passa do valor dele.");
        }

        if (venda.Desconto > venda.Subtotal)
        {
            return ("desconto", "O desconto passa do valor dos itens.");
        }

        if (venda.Total <= 0)
        {
            return ("itens", "O total da venda precisa ser maior que zero.");
        }

        var pago = dados.Pagamentos.Sum(p => p.Valor);
        if (pago + dados.ValorJaCoberto > venda.Total)
        {
            return ("pagamentos", $"Os pagamentos somam R$ {pago:0.00} e passam do que falta da venda, R$ {venda.Total - dados.ValorJaCoberto:0.00}.");
        }

        if (pagamentoIntegral)
        {
            return pago == venda.Total ? null : ("pagamentos", $"Os pagamentos somam R$ {pago:0.00} e a venda vale R$ {venda.Total:0.00}. A venda é paga por inteiro.");
        }

        // Venda de documento: o que não foi pago fica a receber, e precisa de uma data.
        return pago + dados.ValorJaCoberto < venda.Total && dados.VencimentoDoRestante is null ? ("vencimentoDoRestante", "Informe até quando o restante será pago.") : null;
    }

    private static string MensagemDeSemSaldo(IReadOnlyList<SkuSemSaldo> semSaldo, Dictionary<Guid, Sku> skus) =>
        "Sem saldo: " + string.Join("; ", semSaldo.Select(s => s.Descrever($"{skus[s.SkuId].Produto.Referencia} {skus[s.SkuId].Tamanho.Nome}"))) + ".";

    private static Venda Montar(VendaDeDocumento dados, Dictionary<Guid, Sku> skus)
    {
        var venda = new Venda
        {
            ClienteId = dados.ClienteId,
            RevendedorId = dados.RevendedorId,
            Data = dados.Data,
            Origem = dados.Origem,
            TipoDePreco = dados.TipoDePreco,
            Desconto = dados.Desconto,
            Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim(),
        };

        for (var i = 0; i < dados.Itens.Count; i++)
        {
            var item = dados.Itens[i];
            // Sem SKU, é a peça sob medida de uma encomenda: preço vem do pedido e não há custo cadastrado.
            var sku = item.SkuId is { } id ? skus[id] : null;
            var produto = sku?.Produto;
            var novo = new ItemDeVenda
            {
                VendaId = venda.Id,
                Ordem = i + 1,
                SkuId = item.SkuId,
                Descricao = item.Descricao,
                TamanhoLivre = item.Tamanho,
                Quantidade = item.Quantidade,
                PrecoUnitario = item.PrecoUnitario ?? (dados.TipoDePreco == TipoDePreco.Atacado ? sku!.PrecoAtacadoEfetivo : sku!.PrecoVarejoEfetivo),
                Desconto = item.Desconto,
                CustoUnitario = produto?.Custo is > 0 ? produto.Custo : null,
                Origem = item.Origem,
                OrigemItemId = item.OrigemItemId,
            };
            novo.CalcularTotal();
            venda.Itens.Add(novo);
        }

        venda.CalcularTotal();
        return venda;
    }

    private static VendaDto Mapear(Venda v, IReadOnlyList<ContaReceber> titulos, IReadOnlyList<(DevolucaoDeVenda Devolucao, long? NumeroDaTroca)> devolucoes, IReadOnlyDictionary<Guid, string> fotos)
    {
        var voltaram = devolucoes.SelectMany(d => d.Devolucao.Itens).GroupBy(i => i.ItemDeVendaId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantidade));
        var fator = v.Subtotal == 0 ? 0 : v.Total / v.Subtotal;
        // As parcelas do cliente trocadas pela operadora (venda no cartão antecipada) são um assunto do financeiro: a venda mostra o que vai cair.
        titulos = [.. titulos.Where(t => t.Status != StatusDoTitulo.Substituido)];
        var vigentes = titulos.Where(t => t.Status != StatusDoTitulo.Cancelado).ToList();
        var bruto = vigentes.Sum(t => t.Valor);
        var liquido = vigentes.Sum(t => t.ValorLiquidoPrevisto ?? t.Valor);
        var aReceber = vigentes.Where(t => t.Status is StatusDoTitulo.Aberto or StatusDoTitulo.Parcial).ToList();

        return new VendaDto(
            v.Id,
            v.Numero,
            Referenciar(v.Numero),
            v.Data,
            v.ClienteId,
            v.RevendedorId,
            v.Cliente?.Nome ?? v.Revendedor?.Nome ?? "Consumidor final",
            v.Origem,
            v.TipoDePreco,
            v.Subtotal,
            v.Desconto,
            v.Total,
            v.Observacao,
            v.Status,
            v.CanceladaEm,
            v.MotivoDoCancelamento,
            [.. v.Itens.OrderBy(i => i.Ordem).Select(i => new ItemDeVendaDto(i.Id, i.Ordem, i.SkuId, i.Sku?.ProdutoId, i.Sku?.Produto.Referencia ?? ItemDeVenda.ReferenciaSobMedida, i.Sku?.Produto.Nome ?? i.Descricao!, i.Sku?.Tamanho.Nome ?? i.TamanhoLivre ?? "—", i.Quantidade, i.PrecoUnitario, i.Desconto, i.Total, i.Origem, voltaram.GetValueOrDefault(i.Id), Math.Round(i.Total * fator, 2, MidpointRounding.AwayFromZero), i.Sku is null ? null : fotos.GetValueOrDefault(i.Sku.ProdutoId)))],
            [.. titulos.Select(t => new PagamentoDaVendaDto(t.Id, Referencia.DaParcela(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas), t.MeioDePagamento?.Nome, t.Parcela, t.TotalDeParcelas, t.Vencimento, t.Valor, t.TaxaPercentual, t.ValorLiquidoPrevisto ?? t.Valor, t.Status, t.Operadora?.Nome ?? v.Cliente?.Nome ?? v.Revendedor?.Nome ?? "Consumidor final"))],
            new ResumoDoRecebimentoDto(bruto, bruto - liquido, liquido, aReceber.Count == 0 ? null : aReceber.Max(t => t.Vencimento), vigentes.Where(t => t.TaxaRepassadaAoCliente).Sum(t => t.Valor - (t.ValorLiquidoPrevisto ?? t.Valor))),
            aReceber.Sum(t => t.Saldo),
            [.. devolucoes.Select(d => new DevolucaoDto(
                d.Devolucao.Id,
                Referencia.Formatar(TipoDeNumeracao.Devolucao.PrefixoPadrao(), d.Devolucao.Numero),
                d.Devolucao.Data,
                d.Devolucao.Motivo,
                d.Devolucao.Itens.Sum(i => i.Quantidade),
                d.Devolucao.ValorDasPecas,
                d.Devolucao.ValorAbatido,
                d.Devolucao.ValorEstornado,
                d.Devolucao.VendaDeTrocaId,
                d.NumeroDaTroca is { } n ? Referenciar(n) : null))],
            v.Version,
            vigentes.Sum(t => t.Baixas.Where(b => !b.Estornada).Sum(b => b.Troco)));
    }

    private static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Venda.PrefixoPadrao(), numero);
}
