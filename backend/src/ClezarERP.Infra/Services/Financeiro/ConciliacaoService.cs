using System.Data;
using System.Globalization;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Conciliacao;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Financeiro;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// Importa o extrato OFX do banco e liga cada lançamento aos títulos que ele pagou. Um crédito paga vários recebíveis (a operadora do
/// cartão deposita um valor por dia); um débito paga contas a pagar. Conciliar lança as baixas dos títulos escolhidos na conta, e o que
/// se movimenta soma exatamente o valor do banco: se o banco pagou menos do que o esperado, a diferença vira taxa (ou desconto, a pagar);
/// se pagou mais, vira juros. Tudo numa transação serializável: duas pessoas conciliando o mesmo lançamento não se atropelam.
/// </summary>
public sealed class ConciliacaoService(ClezarDbContext db, TimeProvider relogio) : IConciliacaoService
{
    private const int TamanhoMaximoDoArquivo = 5 * 1024 * 1024;
    private const decimal Tolerancia = 0.05m;
    private const decimal ProximidadeParaSugerir = 0.05m;
    private const int MaximoDeCandidatos = 300;

    private static readonly MapaDeListagem<ExtratoImportado> MapaDeExtratos = new MapaDeListagem<ExtratoImportado>(e => e.Id)
        .Busca(e => e.NomeDoArquivo, e => e.ContaBancaria.Nome)
        .Ordenavel("importadoEm", e => e.CriadoEm, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("arquivo", e => e.NomeDoArquivo)
        .FiltroIgual("conta", e => e.ContaBancariaId, texto => (Guid.TryParse(texto, out var id), id));

    private static readonly MapaDeListagem<TransacaoBancaria> MapaDeTransacoes = new MapaDeListagem<TransacaoBancaria>(t => t.Id)
        .Busca(t => t.Descricao, t => t.ContaBancaria.Nome)
        .Ordenavel("data", t => t.Data, padrao: true, direcaoPadrao: DirecaoDeOrdem.Desc)
        .Ordenavel("valor", t => t.Valor)
        .Ordenavel("status", t => t.Status)
        .FiltroIgual("conta", t => t.ContaBancariaId, texto => (Guid.TryParse(texto, out var id), id))
        .FiltroIgual("status", t => t.Status, texto => (Enum.TryParse<StatusDaTransacao>(texto, true, out var status), status))
        .Filtro("data", texto => { var (de, ate) = PeriodoDeDatas.Ler("data", texto); return t => (de == null || t.Data >= de) && (ate == null || t.Data <= ate); });

    private DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    public async Task<ResultadoDeTitulo<ExtratoImportadoDto>> ImportarAsync(ImportarExtratoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var conta = await db.ContasBancarias.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dados.ContaBancariaId, ct);
        if (conta is not { Ativo: true })
        {
            return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("contaBancariaId", conta is null ? "A conta não foi encontrada." : "A conta está desativada.");
        }

        if (conta.Tipo == TipoDeConta.Caixa)
        {
            return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("contaBancariaId", "O caixa não tem extrato de banco. Escolha uma conta corrente.");
        }

        byte[] bytes;
        try
        {
            // Antes de decodificar: um texto gigante não deve alocar o arquivo inteiro só para ser recusado.
            if ((dados.ConteudoBase64?.Length ?? 0) > (TamanhoMaximoDoArquivo / 3 * 4) + 8)
            {
                return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("conteudoBase64", "O arquivo passa de 5 MB.");
            }

            bytes = Convert.FromBase64String(dados.ConteudoBase64 ?? "");
        }
        catch (FormatException)
        {
            return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("conteudoBase64", "O arquivo não pôde ser lido.");
        }

        if (bytes.Length > TamanhoMaximoDoArquivo)
        {
            return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("conteudoBase64", "O arquivo passa de 5 MB.");
        }

        ExtratoOfx extrato;
        try
        {
            extrato = OfxLeitor.Ler(bytes);
        }
        catch (FormatException erro)
        {
            return ResultadoDeTitulo.Invalido<ExtratoImportadoDto>("conteudoBase64", erro.Message);
        }

        var fitids = extrato.Transacoes.Select(t => t.Fitid).Distinct().ToList();
        var conhecidos = (await db.TransacoesBancarias.AsNoTracking().Where(t => t.ContaBancariaId == conta.Id && fitids.Contains(t.Fitid)).Select(t => t.Fitid).ToListAsync(ct)).ToHashSet();

        // O mesmo FITID duas vezes no mesmo arquivo conta como um só.
        var novas = extrato.Transacoes.Where(t => t.Valor != 0).DistinctBy(t => t.Fitid).Where(t => !conhecidos.Contains(t.Fitid)).ToList();
        var registro = new ExtratoImportado
        {
            ContaBancariaId = conta.Id,
            NomeDoArquivo = Texto.Limitar(string.IsNullOrWhiteSpace(dados.NomeDoArquivo) ? "extrato.ofx" : dados.NomeDoArquivo.Trim(), 200),
            Inicio = extrato.Inicio ?? extrato.Transacoes.Min(t => t.Data),
            Fim = extrato.Fim ?? extrato.Transacoes.Max(t => t.Data),
            Transacoes = extrato.Transacoes.Count,
            Novas = novas.Count,
            Repetidas = extrato.Transacoes.Count - novas.Count,
        };
        db.ExtratosImportados.Add(registro);
        db.TransacoesBancarias.AddRange(novas.Select(t => new TransacaoBancaria
        {
            ExtratoImportadoId = registro.Id,
            ContaBancariaId = conta.Id,
            Fitid = t.Fitid,
            Data = t.Data,
            Valor = t.Valor,
            Descricao = t.Descricao.Length == 0 ? "(sem descrição)" : t.Descricao,
            Status = StatusDaTransacao.Pendente,
        }));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException erro) when (erro.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Outra importação do mesmo arquivo gravou no meio: nada foi aplicado.
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Conflito<ExtratoImportadoDto>();
        }

        return ResultadoDeTitulo.Ok(new ExtratoImportadoDto(registro.Id, conta.Id, conta.Nome, registro.NomeDoArquivo, registro.Inicio, registro.Fim, registro.Transacoes, registro.Novas, registro.Repetidas, registro.CriadoEm));
    }

    public Task<PaginaDeResultado<ExtratoImportadoDto>> ExtratosAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.ExtratosImportados.AsNoTracking().ListarAsync(
            MapaDeExtratos,
            parametros,
            e => new ExtratoImportadoDto(e.Id, e.ContaBancariaId, e.ContaBancaria.Nome, e.NomeDoArquivo, e.Inicio, e.Fim, e.Transacoes, e.Novas, e.Repetidas, e.CriadoEm),
            ct);

    public Task<PaginaDeResultado<TransacaoBancariaDto>> TransacoesAsync(ParametrosDeListagem parametros, CancellationToken ct) =>
        db.TransacoesBancarias.AsNoTracking().ListarAsync(
            MapaDeTransacoes,
            parametros,
            t => new TransacaoBancariaDto(t.Id, t.ContaBancariaId, t.ContaBancaria.Nome, t.Data, t.Valor, t.Descricao, t.Fitid, t.Status, t.Motivo, t.ResolvidaEm),
            ct);

    public async Task<ResultadoDeTitulo<IReadOnlyList<SugestaoDeConciliacaoDto>>> SugestoesAsync(Guid transacaoId, CancellationToken ct)
    {
        var transacao = await db.TransacoesBancarias.AsNoTracking().FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<IReadOnlyList<SugestaoDeConciliacaoDto>>();
        }

        if (transacao.Status != StatusDaTransacao.Pendente)
        {
            return ResultadoDeTitulo.Ok<IReadOnlyList<SugestaoDeConciliacaoDto>>([]);
        }

        // Os que vencem até o dia do lançamento (e nos 45 dias antes dele): o que o banco paga já venceu ou vence nesse dia.
        var candidatos = await CarregarCandidatosAsync(transacao, transacao.Data.AddDays(-45), transacao.Data, ct);
        return ResultadoDeTitulo.Ok<IReadOnlyList<SugestaoDeConciliacaoDto>>(Sugerir(Math.Abs(transacao.Valor), candidatos));
    }

    public async Task<ResultadoDeTitulo<IReadOnlyList<CandidatoDeConciliacaoDto>>> CandidatosAsync(Guid transacaoId, CancellationToken ct)
    {
        var transacao = await db.TransacoesBancarias.AsNoTracking().FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<IReadOnlyList<CandidatoDeConciliacaoDto>>();
        }

        var candidatos = transacao.Status == StatusDaTransacao.Pendente ? await CarregarCandidatosAsync(transacao, null, transacao.Data.AddDays(30), ct) : [];
        return ResultadoDeTitulo.Ok<IReadOnlyList<CandidatoDeConciliacaoDto>>([.. candidatos.OrderBy(c => c.Vencimento)]);
    }

    public async Task<ResultadoDeTitulo<ResultadoDaConciliacaoDto>> ConciliarAsync(Guid transacaoId, ConciliarRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var ids = (dados.TituloIds ?? []).Distinct().ToList();
        if (ids.Count == 0)
        {
            return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("tituloIds", "Escolha ao menos um título.");
        }

        await using var transacaoDeBanco = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var resultado = await ConciliarNaTransacaoAsync(transacaoId, ids, ct);
            if (resultado.Sucesso)
            {
                await transacaoDeBanco.CommitAsync(ct);
            }

            return resultado;
        }
        catch (Exception erro) when (erro is DbUpdateConcurrencyException || erro is DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.SerializationFailure or PostgresErrorCodes.UniqueViolation } } || erro is PostgresException { SqlState: PostgresErrorCodes.SerializationFailure })
        {
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Conflito<ResultadoDaConciliacaoDto>();
        }
    }

    public async Task<ResultadoDeTitulo<IReadOnlyList<BaixaExistenteDto>>> BaixasExistentesAsync(Guid transacaoId, CancellationToken ct)
    {
        var transacao = await db.TransacoesBancarias.AsNoTracking().FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<IReadOnlyList<BaixaExistenteDto>>();
        }

        if (transacao.Status != StatusDaTransacao.Pendente)
        {
            return ResultadoDeTitulo.Ok<IReadOnlyList<BaixaExistenteDto>>([]);
        }

        return ResultadoDeTitulo.Ok<IReadOnlyList<BaixaExistenteDto>>(await CarregarBaixasLivresAsync(transacao, ct));
    }

    public async Task<ResultadoDeTitulo<ResultadoDaConciliacaoDto>> VincularAsync(Guid transacaoId, VincularRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var ids = (dados.BaixaIds ?? []).Distinct().ToList();
        if (ids.Count == 0)
        {
            return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("baixaIds", "Escolha ao menos uma baixa.");
        }

        await using var transacaoDeBanco = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var transacao = await db.TransacoesBancarias.FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
            if (transacao is null)
            {
                return ResultadoDeTitulo.NaoEncontrado<ResultadoDaConciliacaoDto>();
            }

            if (transacao.Status != StatusDaTransacao.Pendente)
            {
                return ResultadoDeTitulo.NaoPermitido<ResultadoDaConciliacaoDto>(transacao.Status == StatusDaTransacao.Conciliada ? "Este lançamento já foi conciliado." : "Este lançamento foi ignorado. Reabra para conciliar.");
            }

            // Só vale baixa que o banco poderia ter movimentado: do lado certo, na mesma conta, ainda de pé e sem vínculo.
            var livres = (await CarregarBaixasLivresAsync(transacao, ct, limite: false)).Where(b => ids.Contains(b.BaixaId)).ToList();
            if (livres.Count != ids.Count)
            {
                return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("baixaIds", "Alguma baixa não é desta conta, já foi estornada ou já está ligada a outro lançamento.");
            }

            var soma = livres.Sum(b => b.Movimentado);
            var alvo = Math.Abs(transacao.Valor);
            if (soma != alvo)
            {
                return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("baixaIds", $"As baixas somam R$ {soma.ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',')} e o banco movimentou R$ {alvo.ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',')}.");
            }

            foreach (var baixa in livres)
            {
                db.ConciliacoesDeBaixa.Add(new ConciliacaoDeBaixa { TransacaoBancariaId = transacao.Id, BaixaTipo = baixa.Lado == "Receber" ? nameof(BaixaDeReceber) : nameof(BaixaDePagar), BaixaId = baixa.BaixaId, CriadaPelaConciliacao = false });
            }

            transacao.Status = StatusDaTransacao.Conciliada;
            transacao.ResolvidaEm = Hoje;
            await db.SaveChangesAsync(ct);
            await transacaoDeBanco.CommitAsync(ct);
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Ok(new ResultadoDaConciliacaoDto(transacao.Id, livres.Count, soma, alvo, 0m));
        }
        catch (Exception erro) when (EhConflito(erro))
        {
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Conflito<ResultadoDaConciliacaoDto>();
        }
    }

    public async Task<ResultadoDeTitulo<TransacaoBancariaDto>> DesfazerAsync(Guid transacaoId, DesfazerRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        await using var transacaoDeBanco = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var transacao = await db.TransacoesBancarias.Include(t => t.ContaBancaria).Include(t => t.Baixas).FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
            if (transacao is null)
            {
                return ResultadoDeTitulo.NaoEncontrado<TransacaoBancariaDto>();
            }

            if (transacao.Status != StatusDaTransacao.Conciliada)
            {
                return ResultadoDeTitulo.NaoPermitido<TransacaoBancariaDto>("Só se desfaz um lançamento conciliado.");
            }

            var hoje = Hoje;
            var motivo = Texto.Limitar(string.IsNullOrWhiteSpace(dados.Motivo) ? "Conciliação desfeita." : $"Conciliação desfeita: {dados.Motivo.Trim()}", 300);
            foreach (var vinculo in transacao.Baixas.ToList())
            {
                if (vinculo.CriadaPelaConciliacao)
                {
                    await EstornarAsync(vinculo, motivo, hoje, ct);
                }

                db.ConciliacoesDeBaixa.Remove(vinculo);
            }

            transacao.Status = StatusDaTransacao.Pendente;
            transacao.Motivo = null;
            transacao.ResolvidaEm = null;
            await db.SaveChangesAsync(ct);
            await transacaoDeBanco.CommitAsync(ct);
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Ok(new TransacaoBancariaDto(transacao.Id, transacao.ContaBancariaId, transacao.ContaBancaria.Nome, transacao.Data, transacao.Valor, transacao.Descricao, transacao.Fitid, transacao.Status, transacao.Motivo, transacao.ResolvidaEm));
        }
        catch (Exception erro) when (EhConflito(erro))
        {
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Conflito<TransacaoBancariaDto>();
        }
    }

    /// <summary>Estorna a baixa que a conciliação lançou: o título volta a dever o valor e o extrato ganha o lançamento contrário. Baixa que já foi estornada pelo título fica como está.</summary>
    private async Task EstornarAsync(ConciliacaoDeBaixa vinculo, string motivo, DateOnly hoje, CancellationToken ct)
    {
        Baixa? baixa;
        Titulo? titulo;
        if (vinculo.BaixaTipo == nameof(BaixaDeReceber))
        {
            var b = await db.BaixasDeReceber.FirstOrDefaultAsync(x => x.Id == vinculo.BaixaId, ct);
            baixa = b;
            titulo = b is null ? null : await db.ContasAReceber.FirstOrDefaultAsync(t => t.Id == b.ContaReceberId, ct);
        }
        else
        {
            var b = await db.BaixasDePagar.FirstOrDefaultAsync(x => x.Id == vinculo.BaixaId, ct);
            baixa = b;
            titulo = b is null ? null : await db.ContasAPagar.FirstOrDefaultAsync(t => t.Id == b.ContaPagarId, ct);
        }

        if (baixa is null || titulo is null || baixa.Estornada)
        {
            return;
        }

        var original = await db.LancamentosDeConta.AsNoTracking().FirstOrDefaultAsync(l => l.OrigemTipo == vinculo.BaixaTipo && l.OrigemId == vinculo.BaixaId, ct);
        baixa.EstornadaEm = hoje;
        baixa.MotivoDoEstorno = motivo;
        if (titulo.Status != StatusDoTitulo.Cancelado)
        {
            titulo.DesfazerAbatimento(baixa.Valor);
        }

        if (original is not null)
        {
            db.LancamentosDeConta.Add(new LancamentoDeConta
            {
                ContaBancariaId = original.ContaBancariaId,
                Data = hoje,
                Valor = -original.Valor,
                Tipo = TipoDeLancamento.Estorno,
                Descricao = Texto.Limitar($"Estorno · {original.Descricao}", 200),
                OrigemTipo = vinculo.BaixaTipo,
                OrigemId = vinculo.BaixaId,
            });
        }
    }

    /// <summary>As baixas da conta do lançamento, do lado certo (crédito: recebimentos; débito: pagamentos), de pé, sem vínculo e perto da data.</summary>
    private async Task<List<BaixaExistenteDto>> CarregarBaixasLivresAsync(TransacaoBancaria transacao, CancellationToken ct, bool limite = true)
    {
        var de = transacao.Data.AddDays(-15);
        var ate = transacao.Data.AddDays(15);
        var ligadas = db.ConciliacoesDeBaixa.AsNoTracking().Select(c => c.BaixaId);
        var credito = transacao.Valor > 0;

        if (credito)
        {
            var consulta = db.BaixasDeReceber.AsNoTracking()
                .Where(b => b.ContaBancariaId == transacao.ContaBancariaId && b.EstornadaEm == null && b.Data >= de && b.Data <= ate && !ligadas.Contains(b.Id))
                .OrderBy(b => b.Data).AsQueryable();
            var baixas = await (limite ? consulta.Take(MaximoDeCandidatos) : consulta)
                .Select(b => new { b.Id, b.ContaReceberId, b.ContaReceber.Numero, b.ContaReceber.Parcela, b.ContaReceber.TotalDeParcelas, b.ContaReceber.Descricao, Cliente = b.ContaReceber.Cliente != null ? b.ContaReceber.Cliente.Nome : null, Revendedor = b.ContaReceber.Revendedor != null ? b.ContaReceber.Revendedor.Nome : null, b.Data, b.Valor, b.Juros, b.Multa, b.Desconto, b.Taxa })
                .ToListAsync(ct);
            return [.. baixas.Select(b => new BaixaExistenteDto(b.Id, "Receber", b.ContaReceberId, Referencia.DaParcela(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), b.Numero, b.Parcela, b.TotalDeParcelas), b.Descricao, b.Cliente ?? b.Revendedor, b.Data, b.Valor + b.Juros + b.Multa - b.Desconto - b.Taxa))];
        }

        var consultaPagar = db.BaixasDePagar.AsNoTracking()
            .Where(b => b.ContaBancariaId == transacao.ContaBancariaId && b.EstornadaEm == null && b.Data >= de && b.Data <= ate && !ligadas.Contains(b.Id))
            .OrderBy(b => b.Data).AsQueryable();
        var pagas = await (limite ? consultaPagar.Take(MaximoDeCandidatos) : consultaPagar)
            .Select(b => new { b.Id, b.ContaPagarId, b.ContaPagar.Numero, b.ContaPagar.Parcela, b.ContaPagar.TotalDeParcelas, b.ContaPagar.Descricao, Fornecedor = b.ContaPagar.Fornecedor != null ? b.ContaPagar.Fornecedor.Nome : null, b.Data, b.Valor, b.Juros, b.Multa, b.Desconto })
            .ToListAsync(ct);
        return [.. pagas.Select(b => new BaixaExistenteDto(b.Id, "Pagar", b.ContaPagarId, Referencia.DaParcela(TipoDeNumeracao.ContaPagar.PrefixoPadrao(), b.Numero, b.Parcela, b.TotalDeParcelas), b.Descricao, b.Fornecedor, b.Data, b.Valor + b.Juros + b.Multa - b.Desconto))];
    }

    private static bool EhConflito(Exception erro) =>
        erro is DbUpdateConcurrencyException
        || erro is DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.SerializationFailure or PostgresErrorCodes.UniqueViolation } }
        || erro is PostgresException { SqlState: PostgresErrorCodes.SerializationFailure };

    public async Task<ResultadoDeTitulo<TransacaoBancariaDto>> IgnorarAsync(Guid transacaoId, IgnorarRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var transacao = await db.TransacoesBancarias.Include(t => t.ContaBancaria).FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<TransacaoBancariaDto>();
        }

        if (transacao.Status != StatusDaTransacao.Pendente)
        {
            return ResultadoDeTitulo.NaoPermitido<TransacaoBancariaDto>(transacao.Status == StatusDaTransacao.Conciliada ? "Este lançamento já foi conciliado." : "Este lançamento já foi ignorado.");
        }

        transacao.Status = StatusDaTransacao.Ignorada;
        transacao.Motivo = string.IsNullOrWhiteSpace(dados.Motivo) ? null : Texto.Limitar(dados.Motivo.Trim(), 300);
        transacao.ResolvidaEm = Hoje;
        return await GravarAsync(transacao, ct);
    }

    public async Task<ResultadoDeTitulo<TransacaoBancariaDto>> ReabrirAsync(Guid transacaoId, CancellationToken ct)
    {
        var transacao = await db.TransacoesBancarias.Include(t => t.ContaBancaria).FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<TransacaoBancariaDto>();
        }

        if (transacao.Status != StatusDaTransacao.Ignorada)
        {
            return ResultadoDeTitulo.NaoPermitido<TransacaoBancariaDto>("Só se reabre um lançamento ignorado.");
        }

        transacao.Status = StatusDaTransacao.Pendente;
        transacao.Motivo = null;
        transacao.ResolvidaEm = null;
        return await GravarAsync(transacao, ct);
    }

    private async Task<ResultadoDeTitulo<TransacaoBancariaDto>> GravarAsync(TransacaoBancaria transacao, CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeTitulo.Conflito<TransacaoBancariaDto>();
        }

        return ResultadoDeTitulo.Ok(new TransacaoBancariaDto(transacao.Id, transacao.ContaBancariaId, transacao.ContaBancaria.Nome, transacao.Data, transacao.Valor, transacao.Descricao, transacao.Fitid, transacao.Status, transacao.Motivo, transacao.ResolvidaEm));
    }

    private async Task<ResultadoDeTitulo<ResultadoDaConciliacaoDto>> ConciliarNaTransacaoAsync(Guid transacaoId, List<Guid> ids, CancellationToken ct)
    {
        var transacao = await db.TransacoesBancarias.FirstOrDefaultAsync(t => t.Id == transacaoId, ct);
        if (transacao is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<ResultadoDaConciliacaoDto>();
        }

        if (transacao.Status != StatusDaTransacao.Pendente)
        {
            return ResultadoDeTitulo.NaoPermitido<ResultadoDaConciliacaoDto>(transacao.Status == StatusDaTransacao.Conciliada ? "Este lançamento já foi conciliado." : "Este lançamento foi ignorado. Reabra para conciliar.");
        }

        var credito = transacao.Valor > 0;
        var alvo = Math.Abs(transacao.Valor);

        // Cada título com o que se espera que caia na conta por ele, e uma função que lança a baixa já com a parte do banco.
        var itens = credito ? await ItensDeReceberAsync(ids, ct) : await ItensDePagarAsync(ids, ct);
        if (itens.Count != ids.Count)
        {
            return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("tituloIds", credito ? "Algum título não é uma conta a receber em aberto." : "Algum título não é uma conta a pagar em aberto.");
        }

        var esperado = itens.Sum(i => i.Esperado);
        if (esperado <= 0)
        {
            return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("tituloIds", "Os títulos escolhidos não têm nada a movimentar.");
        }

        // A parte do banco para cada título: proporcional ao esperado, com o resto de centavos no último.
        var partes = Repartir(alvo, itens.Select(i => i.Esperado).ToList());
        if (partes.Any(p => p <= 0))
        {
            return ResultadoDeTitulo.Invalido<ResultadoDaConciliacaoDto>("tituloIds", "O valor do banco é pequeno demais para este número de títulos.");
        }

        for (var i = 0; i < itens.Count; i++)
        {
            var baixa = itens[i].Baixar(transacao, partes[i]);
            db.Add(baixa.Baixa);
            db.LancamentosDeConta.Add(new LancamentoDeConta
            {
                ContaBancariaId = transacao.ContaBancariaId,
                Data = transacao.Data,
                Valor = (credito ? 1 : -1) * partes[i],
                Tipo = TipoDeLancamento.Baixa,
                Descricao = Texto.Limitar($"Conciliação · {itens[i].Referencia} · {itens[i].Descricao}", 200),
                OrigemTipo = baixa.Baixa.GetType().Name,
                OrigemId = baixa.Baixa.Id,
            });
            db.ConciliacoesDeBaixa.Add(new ConciliacaoDeBaixa { TransacaoBancariaId = transacao.Id, BaixaTipo = baixa.Baixa.GetType().Name, BaixaId = baixa.Baixa.Id });
        }

        transacao.Status = StatusDaTransacao.Conciliada;
        transacao.ResolvidaEm = Hoje;
        await db.SaveChangesAsync(ct);
        db.ChangeTracker.Clear();
        return ResultadoDeTitulo.Ok(new ResultadoDaConciliacaoDto(transacao.Id, itens.Count, esperado, alvo, esperado - alvo));
    }

    private async Task<List<ItemDeConciliacao>> ItensDeReceberAsync(List<Guid> ids, CancellationToken ct)
    {
        var titulos = await db.ContasAReceber.Where(t => ids.Contains(t.Id) && (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial)).ToListAsync(ct);
        return [.. titulos.Select(t => new ItemDeConciliacao(
            Referencia.DaParcela(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas),
            t.Descricao,
            EsperadoDoReceber(t),
            (transacao, parte) =>
            {
                var saldo = t.Saldo;
                t.AbaterSaldo(saldo);
                // O banco pagou menos que o saldo: a diferença é a taxa retida. Pagou mais: o excedente é juros.
                return new BaixaLancada(new BaixaDeReceber
                {
                    ContaReceberId = t.Id,
                    Data = transacao.Data,
                    Valor = saldo,
                    Taxa = parte < saldo ? saldo - parte : 0m,
                    Juros = parte > saldo ? parte - saldo : 0m,
                    ContaBancariaId = transacao.ContaBancariaId,
                    MeioDePagamentoId = t.MeioDePagamentoId,
                    Observacao = "Conciliada com o extrato do banco.",
                });
            }))];
    }

    private async Task<List<ItemDeConciliacao>> ItensDePagarAsync(List<Guid> ids, CancellationToken ct)
    {
        var titulos = await db.ContasAPagar.Where(t => ids.Contains(t.Id) && (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial)).ToListAsync(ct);
        return [.. titulos.Select(t => new ItemDeConciliacao(
            Referencia.DaParcela(TipoDeNumeracao.ContaPagar.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas),
            t.Descricao,
            t.Saldo,
            (transacao, parte) =>
            {
                var saldo = t.Saldo;
                t.AbaterSaldo(saldo);
                return new BaixaLancada(new BaixaDePagar
                {
                    ContaPagarId = t.Id,
                    Data = transacao.Data,
                    Valor = saldo,
                    Desconto = parte < saldo ? saldo - parte : 0m,
                    Juros = parte > saldo ? parte - saldo : 0m,
                    ContaBancariaId = transacao.ContaBancariaId,
                    Observacao = "Conciliada com o extrato do banco.",
                });
            }))];
    }

    /// <summary>Os títulos em aberto do lado do lançamento (crédito: a receber; débito: a pagar), com o que se espera que caia na conta por cada um.</summary>
    private async Task<List<CandidatoDeConciliacaoDto>> CarregarCandidatosAsync(TransacaoBancaria transacao, DateOnly? venceDesde, DateOnly venceAte, CancellationToken ct)
    {
        if (transacao.Valor > 0)
        {
            var consulta = db.ContasAReceber.AsNoTracking()
                .Where(t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento <= venceAte);
            if (venceDesde is { } desde)
            {
                consulta = consulta.Where(t => t.Vencimento >= desde);
            }

            var titulos = await consulta.OrderBy(t => t.Vencimento).Take(MaximoDeCandidatos)
                .Select(t => new { t.Id, t.Numero, t.Parcela, t.TotalDeParcelas, t.Descricao, Cliente = t.Operadora != null ? t.Operadora.Nome : t.Cliente != null ? t.Cliente.Nome : null, Revendedor = t.Revendedor != null ? t.Revendedor.Nome : null, t.Vencimento, t.Valor, t.ValorBaixado, t.ValorLiquidoPrevisto, Meio = t.MeioDePagamento != null ? t.MeioDePagamento.Nome : null, MeioDaConta = t.MeioDePagamento != null ? t.MeioDePagamento.ContaBancariaId : null })
                .ToListAsync(ct);
            // Meio que cai em outra conta não entra: o dinheiro dele aparece no extrato de outra conta.
            return [.. titulos.Where(t => t.MeioDaConta is null || t.MeioDaConta == transacao.ContaBancariaId).Select(t => new CandidatoDeConciliacaoDto(
                t.Id,
                Referencia.DaParcela(TipoDeNumeracao.ContaReceber.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas),
                t.Descricao,
                t.Cliente ?? t.Revendedor,
                t.Vencimento,
                t.Valor - t.ValorBaixado,
                Proporcional(t.ValorLiquidoPrevisto, t.Valor, t.ValorBaixado),
                t.Meio))];
        }

        var consultaPagar = db.ContasAPagar.AsNoTracking()
            .Where(t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento <= venceAte);
        if (venceDesde is { } de)
        {
            consultaPagar = consultaPagar.Where(t => t.Vencimento >= de);
        }

        var pagar = await consultaPagar.OrderBy(t => t.Vencimento).Take(MaximoDeCandidatos)
            .Select(t => new { t.Id, t.Numero, t.Parcela, t.TotalDeParcelas, t.Descricao, Fornecedor = t.Fornecedor != null ? t.Fornecedor.Nome : null, t.Vencimento, t.Valor, t.ValorBaixado })
            .ToListAsync(ct);
        return [.. pagar.Select(t => new CandidatoDeConciliacaoDto(
            t.Id,
            Referencia.DaParcela(TipoDeNumeracao.ContaPagar.PrefixoPadrao(), t.Numero, t.Parcela, t.TotalDeParcelas),
            t.Descricao,
            t.Fornecedor,
            t.Vencimento,
            t.Valor - t.ValorBaixado,
            t.Valor - t.ValorBaixado,
            null))];
    }

    private static decimal EsperadoDoReceber(ContaReceber t) => Proporcional(t.ValorLiquidoPrevisto, t.Valor, t.ValorBaixado);

    /// <summary>O líquido previsto é do título inteiro; a parte que ainda está aberta leva a mesma proporção. Sem líquido previsto, vale o saldo.</summary>
    private static decimal Proporcional(decimal? liquidoPrevisto, decimal valor, decimal baixado)
    {
        var saldo = valor - baixado;
        return liquidoPrevisto is { } liquido && valor > 0 ? Math.Round(liquido * saldo / valor, 2, MidpointRounding.AwayFromZero) : saldo;
    }

    /// <summary>Reparte o total entre os pesos, proporcionalmente, em centavos; o resto da divisão fica no último.</summary>
    internal static List<decimal> Repartir(decimal total, IReadOnlyList<decimal> pesos)
    {
        var somaDosPesos = pesos.Sum();
        var partes = new List<decimal>(pesos.Count);
        var usado = 0m;
        for (var i = 0; i < pesos.Count; i++)
        {
            var parte = i == pesos.Count - 1 ? total - usado : Math.Floor(total * pesos[i] / somaDosPesos * 100m) / 100m;
            partes.Add(parte);
            usado += parte;
        }

        return partes;
    }

    /// <summary>
    /// Procura os grupos de títulos cuja soma bate com o valor do banco: um título sozinho; os do mesmo meio e vencimento; e os do mesmo meio
    /// somados do mais antigo para o mais novo (a operadora costuma pagar o que venceu até aquele dia). Vale a soma exata (com tolerância de
    /// centavos) ou, depois, a que chega a 5% do valor; as mais próximas vêm primeiro.
    /// </summary>
    internal static List<SugestaoDeConciliacaoDto> Sugerir(decimal alvo, IReadOnlyList<CandidatoDeConciliacaoDto> candidatos)
    {
        var grupos = new List<(string Descricao, List<CandidatoDeConciliacaoDto> Titulos)>();

        foreach (var c in candidatos)
        {
            grupos.Add(($"{c.Referencia} · {c.Descricao}", [c]));
        }

        foreach (var porMeio in candidatos.GroupBy(c => c.MeioDePagamento ?? ""))
        {
            var nomeDoMeio = porMeio.Key.Length == 0 ? "Sem meio" : porMeio.Key;
            foreach (var dia in porMeio.GroupBy(c => c.Vencimento).Where(g => g.Count() > 1))
            {
                grupos.Add(($"{nomeDoMeio} · vencimento {dia.Key:dd/MM/yyyy} ({dia.Count()} títulos)", [.. dia]));
            }

            var acumulado = new List<CandidatoDeConciliacaoDto>();
            foreach (var c in porMeio.OrderBy(x => x.Vencimento))
            {
                acumulado.Add(c);
                if (acumulado.Count > 1)
                {
                    grupos.Add(($"{nomeDoMeio} · tudo até {c.Vencimento:dd/MM/yyyy} ({acumulado.Count} títulos)", [.. acumulado]));
                }
            }
        }

        return [.. grupos
            .Select(g => (g.Descricao, g.Titulos, Esperado: g.Titulos.Sum(t => t.Esperado)))
            .Select(g => (g.Descricao, g.Titulos, g.Esperado, Diferenca: g.Esperado - alvo))
            .Where(g => Math.Abs(g.Diferenca) <= Tolerancia || Math.Abs(g.Diferenca) <= alvo * ProximidadeParaSugerir)
            .GroupBy(g => string.Join('|', g.Titulos.Select(t => t.Id).Order()))
            .Select(g => g.First())
            .OrderBy(g => Math.Abs(g.Diferenca)).ThenBy(g => g.Titulos.Count)
            .Take(5)
            .Select(g => new SugestaoDeConciliacaoDto(g.Descricao, [.. g.Titulos.Select(t => t.Id)], g.Titulos.Count, g.Esperado, g.Diferenca))];
    }

    private sealed record BaixaLancada(Baixa Baixa);

    private sealed record ItemDeConciliacao(string Referencia, string Descricao, decimal Esperado, Func<TransacaoBancaria, decimal, BaixaLancada> LancarBaixa)
    {
        public BaixaLancada Baixar(TransacaoBancaria transacao, decimal parte) => LancarBaixa(transacao, parte);
    }
}
