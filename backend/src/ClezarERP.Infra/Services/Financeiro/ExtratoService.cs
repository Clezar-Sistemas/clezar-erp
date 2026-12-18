using System.Globalization;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Extrato;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// O extrato das contas: lançamentos que nunca são alterados e o saldo que sai deles. Transferência e ajuste são gravados aqui;
/// o lançamento das baixas nasce junto com a baixa (<see cref="TituloService{TTitulo, TBaixa, TDto, TRequest}"/>).
/// </summary>
public sealed class ExtratoService(ClezarDbContext db) : IExtratoService
{
    private static readonly MapaDeListagem<LancamentoDeConta> Mapa = new MapaDeListagem<LancamentoDeConta>(l => l.Id)
        .Busca(l => l.Descricao, l => l.ContaBancaria.Nome)
        .Ordenavel("data", l => l.Data, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("valor", l => l.Valor)
        .Ordenavel("conta", l => l.ContaBancaria.Nome)
        .FiltroIgual("conta", l => l.ContaBancariaId, texto => (Guid.TryParse(texto, out var id), id))
        .FiltroIgual("tipo", l => l.Tipo, texto => (Enum.TryParse<TipoDeLancamento>(texto, true, out var tipo), tipo))
        .Filtro("de", texto => { var data = Data("de", texto); return l => l.Data >= data; })
        .Filtro("ate", texto => { var data = Data("ate", texto); return l => l.Data <= data; })
        .Filtro("data", texto => { var (de, ate) = PeriodoDeDatas.Ler("data", texto); return l => (de == null || l.Data >= de) && (ate == null || l.Data <= ate); });

    public Task<PaginaDeResultado<LancamentoDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.LancamentosDeConta.AsNoTracking().ListarAsync(
            Mapa,
            parametros,
            l => new LancamentoDto(l.Id, l.Data, l.ContaBancariaId, l.ContaBancaria.Nome, l.Tipo, l.Descricao, l.Valor, l.OrigemTipo, l.OrigemId, l.TransferenciaId),
            ct);

    public async Task<IReadOnlyList<SaldoDaContaDto>> SaldosAsync(CancellationToken ct) =>
        await db.ContasBancarias.AsNoTracking()
            .OrderBy(c => c.Nome)
            .Select(c => new
            {
                c.Id,
                c.Nome,
                c.Tipo,
                c.SaldoInicial,
                c.Ativo,
                Movimento = db.LancamentosDeConta.Where(l => l.ContaBancariaId == c.Id).Sum(l => (decimal?)l.Valor) ?? 0m,
            })
            .Select(c => new SaldoDaContaDto(c.Id, c.Nome, c.Tipo, c.SaldoInicial, c.Movimento, c.SaldoInicial + c.Movimento, c.Ativo))
            .ToListAsync(ct);

    public async Task<ResultadoDeTitulo<IReadOnlyList<LancamentoDto>>> TransferirAsync(TransferenciaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);
        static ResultadoDeTitulo<IReadOnlyList<LancamentoDto>> Falha(string campo, string erro) => ResultadoDeTitulo.Invalido<IReadOnlyList<LancamentoDto>>(campo, erro);

        if (dados.ContaDeOrigemId == dados.ContaDeDestinoId)
        {
            return Falha("contaDeDestinoId", "Escolha uma conta diferente da de origem.");
        }

        var ids = new[] { dados.ContaDeOrigemId, dados.ContaDeDestinoId };
        var contas = await db.ContasBancarias.AsNoTracking().Where(c => ids.Contains(c.Id)).ToListAsync(ct);
        var origem = contas.FirstOrDefault(c => c.Id == dados.ContaDeOrigemId);
        var destino = contas.FirstOrDefault(c => c.Id == dados.ContaDeDestinoId);
        if (origem is not { Ativo: true })
        {
            return Falha("contaDeOrigemId", origem is null ? "A conta de origem não foi encontrada." : "A conta de origem está desativada.");
        }

        if (destino is not { Ativo: true })
        {
            return Falha("contaDeDestinoId", destino is null ? "A conta de destino não foi encontrada." : "A conta de destino está desativada.");
        }

        var transferencia = Guid.CreateVersion7();
        var saida = Novo(origem.Id, dados.Data, -dados.Valor, TipoDeLancamento.Transferencia, $"Transferência para {destino.Nome}", dados.Observacao, transferencia);
        var entrada = Novo(destino.Id, dados.Data, dados.Valor, TipoDeLancamento.Transferencia, $"Transferência de {origem.Nome}", dados.Observacao, transferencia);
        db.LancamentosDeConta.AddRange(saida, entrada);
        await db.SaveChangesAsync(ct);

        return ResultadoDeTitulo.Ok<IReadOnlyList<LancamentoDto>>([Mapear(saida, origem.Nome), Mapear(entrada, destino.Nome)]);
    }

    public async Task<ResultadoDeTitulo<bool>> LancarDevolucaoAsync(Guid contaBancariaId, DateOnly data, decimal valor, string descricao, Guid devolucaoId, CancellationToken ct)
    {
        var conta = await db.ContasBancarias.AsNoTracking().FirstOrDefaultAsync(c => c.Id == contaBancariaId, ct);
        if (conta is not { Ativo: true })
        {
            return ResultadoDeTitulo.Invalido<bool>("contaBancariaId", conta is null ? "A conta não foi encontrada." : "A conta está desativada.");
        }

        var lancamento = Novo(conta.Id, data, -valor, TipoDeLancamento.Devolucao, descricao, null, null);
        lancamento.OrigemTipo = nameof(DevolucaoDeVenda);
        lancamento.OrigemId = devolucaoId;
        db.LancamentosDeConta.Add(lancamento);
        await db.SaveChangesAsync(ct);
        return ResultadoDeTitulo.Ok(true);
    }

    public async Task<ResultadoDeTitulo<LancamentoDto>> AjustarAsync(AjusteRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var conta = await db.ContasBancarias.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dados.ContaBancariaId, ct);
        if (conta is not { Ativo: true })
        {
            return ResultadoDeTitulo.Invalido<LancamentoDto>("contaBancariaId", conta is null ? "A conta não foi encontrada." : "A conta está desativada.");
        }

        var lancamento = Novo(conta.Id, dados.Data, dados.Valor, TipoDeLancamento.Ajuste, $"Ajuste: {dados.Motivo.Trim()}", null, null);
        db.LancamentosDeConta.Add(lancamento);
        await db.SaveChangesAsync(ct);
        return ResultadoDeTitulo.Ok(Mapear(lancamento, conta.Nome));
    }

    private static LancamentoDeConta Novo(Guid conta, DateOnly data, decimal valor, TipoDeLancamento tipo, string descricao, string? observacao, Guid? transferencia) => new()
    {
        ContaBancariaId = conta,
        Data = data,
        Valor = valor,
        Tipo = tipo,
        Descricao = Texto.Limitar(string.IsNullOrWhiteSpace(observacao) ? descricao : $"{descricao} · {observacao.Trim()}", 200),
        TransferenciaId = transferencia,
    };

    private static LancamentoDto Mapear(LancamentoDeConta l, string conta) =>
        new(l.Id, l.Data, l.ContaBancariaId, conta, l.Tipo, l.Descricao, l.Valor, l.OrigemTipo, l.OrigemId, l.TransferenciaId);

    private static DateOnly Data(string filtro, string texto) =>
        DateOnly.TryParseExact(texto, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            ? data
            : throw new ListagemInvalidaException($"filtro.{filtro}", "Uma das datas do filtro não vale. Escolha a data de novo.");
}
