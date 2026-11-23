using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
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
    TimeProvider relogio) : IVendaService, IRegistradorDeVendaDeDocumento
{
    private const int MaximoDeProdutosNaBusca = 30;

    private static readonly MapaDeListagem<Venda> Mapa = new MapaDeListagem<Venda>(v => v.Id)
        .Busca(v => v.Cliente!.Nome, v => v.Revendedor!.Nome)
        .Ordenavel("data", v => v.Data, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("numero", v => v.Numero)
        .Ordenavel("pessoa", v => v.Cliente != null ? v.Cliente.Nome : v.Revendedor != null ? v.Revendedor.Nome : "")
        .Ordenavel("total", v => v.Total)
        .Ordenavel("status", v => v.Status)
        .FiltroIgual("status", v => v.Status, texto => (Enum.TryParse<StatusDaVenda>(texto, true, out var status), status))
        .FiltroIgual("origem", v => v.Origem, texto => (Enum.TryParse<OrigemDaVenda>(texto, true, out var origem), origem))
        .FiltroIgual("clienteId", v => v.ClienteId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
        .Filtro("data", texto =>
        {
            var (de, ate) = PeriodoDeDatas.Ler("data", texto);
            return v => (de == null || v.Data >= de) && (ate == null || v.Data <= ate);
        });

    public async Task<PaginaDeResultado<VendaResumoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Vendas.AsNoTracking(), parametros, TipoDeNumeracao.Venda, ct);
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
                v.Status),
            ct);

        // A referência (VEN-000001) é só apresentação: monta-se depois da consulta, como nas contas.
        return new PaginaDeResultado<VendaResumoDto>([.. pagina.Itens.Select(v => v with { Referencia = Referenciar(v.Numero) })], pagina.Total);
    }

    public async Task<TotaisDeVendasDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Vendas.AsNoTracking(), parametros, TipoDeNumeracao.Venda, ct);
        var filtradas = origem.Filtrar(Mapa, ajustados);

        // Uma consulta por total: cada uma é uma soma simples no banco.
        var geradas = filtradas.Where(v => v.Status == StatusDaVenda.Gerada);
        var canceladas = filtradas.Where(v => v.Status == StatusDaVenda.Cancelada);
        return new TotaisDeVendasDto(
            await geradas.SumAsync(v => (decimal?)v.Total, ct) ?? 0m,
            await geradas.CountAsync(ct),
            await geradas.SumAsync(v => (int?)v.Itens.Sum(i => i.Quantidade), ct) ?? 0,
            await canceladas.SumAsync(v => (decimal?)v.Total, ct) ?? 0m,
            await canceladas.CountAsync(ct));
    }

    public async Task<ResultadoDeVenda<VendaDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var venda = await db.Vendas.AsNoTracking()
            .Include(v => v.Cliente)
            .Include(v => v.Revendedor)
            .Include(v => v.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s.Produto)
            .Include(v => v.Itens).ThenInclude(i => i.Sku).ThenInclude(s => s.Tamanho)
            .AsSplitQuery()
            .FirstOrDefaultAsync(v => v.Id == id, ct);
        if (venda is null)
        {
            return ResultadoDeVenda.NaoEncontrado<VendaDto>();
        }

        var titulos = await db.ContasAReceber.AsNoTracking()
            .Include(t => t.MeioDePagamento)
            .Where(t => t.OrigemTipo == Venda.OrigemDosTitulos && t.OrigemId == id)
            .OrderBy(t => t.Numero)
            .ToListAsync(ct);

        return ResultadoDeVenda.Ok(Mapear(venda, titulos));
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

        var skuIds = dados.Itens.Select(i => i.SkuId).Distinct().ToList();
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
        if (ConferirMeios(dados.Pagamentos, meios) is { } meioInvalido)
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
            [.. venda.Itens.Where(i => i.Origem == OrigemDoItem.Estoque).Select(i => new MovimentoDeSku(i.SkuId, TipoDeMovimentacao.Saida, i.Quantidade))],
            Venda.OrigemDosTitulos,
            venda.Id,
            $"Venda {referencia}",
            politica.PermitirVendaSemEstoque,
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
            if (await ReceberAsync(dados, venda, referencia, i, meios[dados.Pagamentos[i].MeioDePagamentoId], ct) is { } recusa)
            {
                return recusa;
            }
        }

        var resto = venda.Total - dados.Pagamentos.Sum(p => p.Valor);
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
            [.. existente.Itens.Where(i => i.Origem == OrigemDoItem.Estoque).Select(i => new MovimentoDeSku(i.SkuId, TipoDeMovimentacao.Devolucao, i.Quantidade))],
            Venda.OrigemDosTitulos,
            id,
            $"Cancelamento da venda {Referenciar(existente.Numero)}",
            true,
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

    public async Task<IReadOnlyList<ProdutoParaVendaDto>> ProdutosParaVendaAsync(string? busca, CancellationToken ct)
    {
        var pagina = await saldos.ListarSaldosAsync(new ParametrosDeListagem { Busca = busca, Tamanho = MaximoDeProdutosNaBusca }, ct);
        var ativos = pagina.Itens.Where(s => s.Ativo).ToList();
        var ids = ativos.Select(s => s.ProdutoId).ToList();
        var precos = await db.Produtos.AsNoTracking().Where(p => ids.Contains(p.Id)).Select(p => new { p.Id, p.PrecoVarejo, p.PrecoAtacado }).ToDictionaryAsync(p => p.Id, ct);

        return [.. ativos.Select(s => new ProdutoParaVendaDto(
            s.ProdutoId,
            s.Referencia,
            s.Produto,
            s.ImagemUrl,
            precos[s.ProdutoId].PrecoVarejo,
            precos[s.ProdutoId].PrecoAtacado,
            [.. s.Tamanhos.Select(t => new TamanhoParaVendaDto(t.SkuId, t.Tamanho, t.Quantidade))]))];
    }

    /// <summary>Cria as contas a receber de um pagamento e, se o meio é imediato, recebe na hora na conta dele. Devolve a recusa, ou nada.</summary>
    private async Task<ResultadoDeVenda<VendaDto>?> ReceberAsync(VendaDeDocumento dados, Venda venda, string referencia, int indice, MeioDePagamento meio, CancellationToken ct)
    {
        var pagamento = dados.Pagamentos[indice];
        var titulos = await receber.CriarDeOrigemAsync(
            new ContaReceberRequest(
                dados.ClienteId,
                dados.RevendedorId,
                $"Venda {referencia}",
                pagamento.Valor,
                pagamento.Parcelas,
                venda.Data,
                pagamento.PrimeiroVencimento,
                meio.Id,
                pagamento.Bandeira,
                null,
                venda.Observacao),
            Venda.OrigemDosTitulos,
            venda.Id,
            ct);
        if (!titulos.Sucesso)
        {
            return titulos.Falha == FalhaDeTitulo.Invalido
                ? ResultadoDeVenda.Invalido<VendaDto>($"pagamentos[{indice}].{titulos.Campo}", titulos.Mensagem!)
                : ResultadoDeVenda.NaoPermitido<VendaDto>(titulos.Mensagem ?? "As contas a receber da venda não puderam ser geradas.");
        }

        if (meio.AguardaConciliacao)
        {
            return null;
        }

        foreach (var titulo in titulos.Valor!)
        {
            var baixa = await receber.BaixarDaOrigemAsync(titulo.Id, new BaixaRequest(venda.Data, titulo.Valor, 0m, 0m, 0m, null, meio.ContaBancariaId!.Value, meio.Id, null), ct);
            if (!baixa.Sucesso)
            {
                return baixa.Falha == FalhaDeTitulo.Invalido
                    ? ResultadoDeVenda.Invalido<VendaDto>($"pagamentos[{indice}].{baixa.Campo}", baixa.Mensagem!)
                    : ResultadoDeVenda.NaoPermitido<VendaDto>(baixa.Mensagem ?? "O recebimento da venda não pôde ser lançado.");
            }
        }

        return null;
    }

    /// <summary>Cada meio existe, está ativo, não cobra a taxa do cliente (ainda não tratado) e, se recebe na hora, tem a conta em que cai.</summary>
    private static (string Campo, string Mensagem)? ConferirMeios(IReadOnlyList<PagamentoDaVendaRequest> pagamentos, Dictionary<Guid, MeioDePagamento> meios)
    {
        for (var i = 0; i < pagamentos.Count; i++)
        {
            var campo = $"pagamentos[{i}].meioDePagamentoId";
            if (!meios.TryGetValue(pagamentos[i].MeioDePagamentoId, out var meio))
            {
                return (campo, "O meio de pagamento não foi encontrado.");
            }

            if (!meio.Ativo)
            {
                return (campo, $"O meio {meio.Nome} está desativado.");
            }

            if (meio.QuemPagaATaxa == QuemPagaATaxa.Cliente && meio.Tipo.EhCartao())
            {
                return (campo, $"O meio {meio.Nome} cobra a taxa do cliente, o que a venda ainda não trata. Use um meio em que a empresa assume a taxa.");
            }

            if (!meio.AguardaConciliacao && meio.ContaBancariaId is null)
            {
                return (campo, $"O meio {meio.Nome} é recebido na hora, mas não tem a conta em que o dinheiro cai. Configure no cadastro do meio.");
            }
        }

        return null;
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
        if (pago > venda.Total)
        {
            return ("pagamentos", $"Os pagamentos somam R$ {pago:0.00} e passam do valor da venda, R$ {venda.Total:0.00}.");
        }

        if (pagamentoIntegral)
        {
            return pago == venda.Total ? null : ("pagamentos", $"Os pagamentos somam R$ {pago:0.00} e a venda vale R$ {venda.Total:0.00}. A venda é paga por inteiro.");
        }

        // Venda de documento: o que não foi pago fica a receber, e precisa de uma data.
        return pago < venda.Total && dados.VencimentoDoRestante is null ? ("vencimentoDoRestante", "Informe até quando o restante será pago.") : null;
    }

    private static string MensagemDeSemSaldo(IReadOnlyList<SkuSemSaldo> semSaldo, Dictionary<Guid, Sku> skus) =>
        "Sem saldo: " + string.Join("; ", semSaldo.Select(s => $"{skus[s.SkuId].Produto.Referencia} {skus[s.SkuId].Tamanho.Nome} (há {s.Disponivel}, pediu {s.Pedido})")) + ".";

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
            var produto = skus[item.SkuId].Produto;
            var novo = new ItemDeVenda
            {
                VendaId = venda.Id,
                Ordem = i + 1,
                SkuId = item.SkuId,
                Quantidade = item.Quantidade,
                PrecoUnitario = item.PrecoUnitario ?? (dados.TipoDePreco == TipoDePreco.Atacado ? produto.PrecoAtacado : produto.PrecoVarejo),
                Desconto = item.Desconto,
                Origem = item.Origem,
                OrigemItemId = item.OrigemItemId,
            };
            novo.CalcularTotal();
            venda.Itens.Add(novo);
        }

        venda.CalcularTotal();
        return venda;
    }

    private static VendaDto Mapear(Venda v, IReadOnlyList<ContaReceber> titulos)
    {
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
            [.. v.Itens.OrderBy(i => i.Ordem).Select(i => new ItemDeVendaDto(i.Id, i.Ordem, i.SkuId, i.Sku.ProdutoId, i.Sku.Produto.Referencia, i.Sku.Produto.Nome, i.Sku.Tamanho.Nome, i.Quantidade, i.PrecoUnitario, i.Desconto, i.Total, i.Origem))],
            [.. titulos.Select(t => new PagamentoDaVendaDto(t.Id, Referencia.Formatar(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), t.Numero), t.MeioDePagamento?.Nome, t.Parcela, t.TotalDeParcelas, t.Vencimento, t.Valor, t.TaxaPercentual, t.ValorLiquidoPrevisto ?? t.Valor, t.Status))],
            new ResumoDoRecebimentoDto(bruto, bruto - liquido, liquido, aReceber.Count == 0 ? null : aReceber.Max(t => t.Vencimento)));
    }

    private static string Referenciar(long numero) => Referencia.Formatar(TipoDeNumeracao.Venda.PrefixoPadrao(), numero);
}
