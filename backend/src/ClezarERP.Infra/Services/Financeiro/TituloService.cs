using System.Globalization;
using System.Linq.Expressions;
using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Application.Comum.Listagem;
using ClezarERP.Application.Financeiro.Consultas;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// A lógica que a conta a receber e a conta a pagar têm em comum: listar, ver, gravar parcelas com número, baixar (com o lançamento no
/// extrato) e cancelar. Cada uma só diz de onde vêm os títulos, como vira DTO e o que é só dela (quem é a pessoa, a taxa do cartão).
/// A baixa e o lançamento no extrato saem na mesma gravação: ou saem os dois ou nenhum. Duas baixas ao mesmo tempo no mesmo
/// título não se atropelam: a segunda é recusada (conflito).
/// </summary>
public abstract class TituloService<TTitulo, TBaixa, TDto, TRequest>(ClezarDbContext db, INumeracao numeracao, TimeProvider relogio)
    : ITituloService<TDto, TRequest>
    where TTitulo : Titulo
    where TBaixa : Baixa
{
    protected ClezarDbContext Contexto => db;

    protected INumeracao Numeracao => numeracao;

    protected abstract TipoDeNumeracao TipoDeNumeracao { get; }

    /// <summary>O título com tudo que o DTO mostra (pessoa, categoria...), para leitura.</summary>
    protected abstract IQueryable<TTitulo> ParaLeitura { get; }

    /// <summary>As baixas do título, com a conta e o meio.</summary>
    protected abstract IQueryable<TBaixa> BaixasDo(Guid tituloId);

    /// <summary>A que título a baixa pertence.</summary>
    protected abstract Guid TituloDaBaixa(TBaixa baixa);

    protected abstract MapaDeListagem<TTitulo> CriarMapa(DateOnly hoje);

    protected abstract TDto Mapear(TTitulo titulo, DateOnly hoje);

    protected abstract BaixaDto Mapear(TBaixa baixa);

    /// <summary>Monta a baixa do título, ou devolve o campo e o motivo se os dados não servem.</summary>
    protected abstract (TBaixa? Baixa, string? Campo, string? Erro) NovaBaixa(TTitulo titulo, BaixaRequest dados);

    /// <summary>1 se a baixa põe dinheiro na conta (receber), -1 se tira (pagar).</summary>
    protected abstract int SentidoNaConta { get; }

    public abstract Task<ResultadoDeTitulo<IReadOnlyList<TDto>>> CriarAsync(TRequest dados, CancellationToken ct);

    protected DateOnly Hoje => RelogioDoBrasil.Hoje(relogio);

    public async Task<PaginaDeResultado<TDto>> ListarAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(ParaLeitura, parametros, TipoDeNumeracao, ct);
        var pagina = await origem.ListarAsync(CriarMapa(hoje), ajustados, t => t, ct);
        return new PaginaDeResultado<TDto>([.. pagina.Itens.Select(t => Mapear(t, hoje))], pagina.Total);
    }

    public async Task<TotaisDeTitulosDto> TotaisAsync(ParametrosDeListagem parametros, CancellationToken ct)
    {
        var hoje = Hoje;
        var (origem, ajustados) = await BuscaPorNumero.AplicarAsync(db.Set<TTitulo>().AsNoTracking(), parametros, TipoDeNumeracao, ct);
        var filtrados = origem.Filtrar(CriarMapa(hoje), ajustados);
        var abertos = filtrados.Where(t => t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial);

        // Uma consulta por total: cada uma é uma soma simples no banco.
        var aberto = await abertos.SumAsync(t => (decimal?)(t.Valor - t.ValorBaixado), ct) ?? 0m;
        var vencido = await abertos.Where(t => t.Vencimento < hoje).SumAsync(t => (decimal?)(t.Valor - t.ValorBaixado), ct) ?? 0m;
        var quitado = await filtrados.Where(t => t.Status == StatusDoTitulo.Quitado).SumAsync(t => (decimal?)t.ValorBaixado, ct) ?? 0m;
        var quantidade = await filtrados.CountAsync(ct);
        return new TotaisDeTitulosDto(aberto, vencido, aberto - vencido, quitado, quantidade);
    }

    public async Task<ResultadoDeTitulo<TDto>> ObterAsync(Guid id, CancellationToken ct)
    {
        var titulo = await ParaLeitura.FirstOrDefaultAsync(t => t.Id == id, ct);
        return titulo is null ? ResultadoDeTitulo.NaoEncontrado<TDto>() : ResultadoDeTitulo.Ok(Mapear(titulo, Hoje));
    }

    public async Task<ResultadoDeTitulo<IReadOnlyList<BaixaDto>>> BaixasAsync(Guid id, CancellationToken ct)
    {
        if (!await db.Set<TTitulo>().AnyAsync(t => t.Id == id, ct))
        {
            return ResultadoDeTitulo.NaoEncontrado<IReadOnlyList<BaixaDto>>();
        }

        var baixas = await BaixasDo(id).OrderBy(b => b.Data).ThenBy(b => b.CriadoEm).ToListAsync(ct);
        return ResultadoDeTitulo.Ok<IReadOnlyList<BaixaDto>>([.. baixas.Select(Mapear)]);
    }

    public Task<ResultadoDeTitulo<TDto>> BaixarAsync(Guid id, BaixaRequest dados, CancellationToken ct) => BaixarComoAsync(id, dados, false, ct);

    /// <summary>A baixa, lançada à mão (<c>automatica</c> falso) ou junto com o documento de origem (verdadeiro: ele a estorna ao ser cancelado).</summary>
    protected async Task<ResultadoDeTitulo<TDto>> BaixarComoAsync(Guid id, BaixaRequest dados, bool automatica, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var titulo = await db.Set<TTitulo>().FirstOrDefaultAsync(t => t.Id == id, ct);
        if (titulo is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<TDto>();
        }

        if (titulo.Status is StatusDoTitulo.Quitado or StatusDoTitulo.Cancelado or StatusDoTitulo.Substituido)
        {
            return ResultadoDeTitulo.NaoPermitido<TDto>(titulo.Status switch
            {
                StatusDoTitulo.Quitado => "O título já está quitado.",
                StatusDoTitulo.Substituido => "O título foi substituído por outro: receba o título novo.",
                _ => "O título está cancelado.",
            });
        }

        if (dados.Valor > titulo.Saldo)
        {
            return ResultadoDeTitulo.Invalido<TDto>("valor", $"O valor passa do saldo do título (R$ {titulo.Saldo.ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',')}).");
        }

        var conta = await db.ContasBancarias.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dados.ContaBancariaId, ct);
        if (conta is not { Ativo: true })
        {
            return ResultadoDeTitulo.Invalido<TDto>("contaBancariaId", conta is null ? "A conta não foi encontrada." : "A conta está desativada.");
        }

        if (dados.MeioDePagamentoId is { } meioId && !await db.MeiosDePagamento.AnyAsync(m => m.Id == meioId, ct))
        {
            return ResultadoDeTitulo.Invalido<TDto>("meioDePagamentoId", "O meio de pagamento não foi encontrado.");
        }

        if (await RecusaDoTrocoAsync(dados, ct) is { } trocoInvalido)
        {
            return ResultadoDeTitulo.Invalido<TDto>("troco", trocoInvalido);
        }

        var (baixa, campo, erro) = NovaBaixa(titulo, dados);
        if (baixa is null)
        {
            return ResultadoDeTitulo.Invalido<TDto>(campo!, erro!);
        }

        if (baixa.ValorMovimentado <= 0)
        {
            return ResultadoDeTitulo.Invalido<TDto>("desconto", "Desconto e taxa não podem zerar o valor da baixa.");
        }

        baixa.Automatica = automatica;
        titulo.AbaterSaldo(baixa.Valor);
        db.Add(baixa);
        db.LancamentosDeConta.Add(new LancamentoDeConta
        {
            ContaBancariaId = conta.Id,
            Data = baixa.Data,
            Valor = SentidoNaConta * baixa.ValorMovimentado,
            Tipo = TipoDeLancamento.Baixa,
            Descricao = Texto.Limitar($"{Referencia.DaParcela(TipoDeNumeracao.PrefixoPadrao(), titulo.Numero, titulo.Parcela, titulo.TotalDeParcelas)} · {titulo.Descricao}", 200),
            OrigemTipo = typeof(TBaixa).Name,
            OrigemId = baixa.Id,
        });

        if (!await SalvarAsync(ct))
        {
            return ResultadoDeTitulo.Conflito<TDto>();
        }

        return await ObterAsync(id, ct);
    }

    /// <summary>Troco só existe no que se recebe em dinheiro. Sem meio informado, vale (o caixa).</summary>
    private async Task<string?> RecusaDoTrocoAsync(BaixaRequest dados, CancellationToken ct)
    {
        if (dados.Troco is not { } troco || troco == 0)
        {
            return null;
        }

        if (troco < 0 || troco > 100_000m || troco != decimal.Round(troco, 2))
        {
            return "O troco não pode ser negativo e tem no máximo 2 casas.";
        }

        if (SentidoNaConta < 0)
        {
            return "Só há troco no recebimento.";
        }

        return dados.MeioDePagamentoId is { } meio && await db.MeiosDePagamento.AnyAsync(m => m.Id == meio && m.Tipo != MetodoDePagamento.Dinheiro, ct)
            ? "Só há troco em dinheiro."
            : null;
    }

    public async Task<ResultadoDeTitulo<TDto>> EstornarBaixaAsync(Guid id, Guid baixaId, EstornoRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        var titulo = await db.Set<TTitulo>().FirstOrDefaultAsync(t => t.Id == id, ct);
        var baixa = await db.Set<TBaixa>().FirstOrDefaultAsync(b => b.Id == baixaId, ct);
        if (titulo is null || baixa is null || TituloDaBaixa(baixa) != id)
        {
            return ResultadoDeTitulo.NaoEncontrado<TDto>();
        }

        if (baixa.Estornada)
        {
            return ResultadoDeTitulo.NaoPermitido<TDto>("Esta baixa já foi estornada.");
        }

        var motivo = dados.Motivo?.Trim() ?? "";
        if (motivo.Length < 3)
        {
            return ResultadoDeTitulo.Invalido<TDto>("motivo", "Explique o motivo do estorno.");
        }

        if (titulo.Status is StatusDoTitulo.Cancelado or StatusDoTitulo.Substituido)
        {
            return ResultadoDeTitulo.NaoPermitido<TDto>(titulo.Status == StatusDoTitulo.Cancelado ? "O título está cancelado." : "O título foi substituído por outro: estorne a baixa antes de substituir, não depois.");
        }

        // O lançamento que a baixa fez no extrato: o estorno devolve exatamente o contrário, na mesma conta.
        var origem = typeof(TBaixa).Name;
        var original = await db.LancamentosDeConta.AsNoTracking().FirstOrDefaultAsync(l => l.OrigemTipo == origem && l.OrigemId == baixaId, ct);
        if (original is null)
        {
            return ResultadoDeTitulo.NaoPermitido<TDto>("A baixa não tem lançamento no extrato.");
        }

        var data = dados.Data ?? Hoje;
        baixa.EstornadaEm = data;
        baixa.MotivoDoEstorno = Texto.Limitar(motivo, 300);
        titulo.DesfazerAbatimento(baixa.Valor);
        db.LancamentosDeConta.Add(new LancamentoDeConta
        {
            ContaBancariaId = original.ContaBancariaId,
            Data = data,
            Valor = -original.Valor,
            Tipo = TipoDeLancamento.Estorno,
            Descricao = Texto.Limitar($"Estorno · {original.Descricao}", 200),
            OrigemTipo = origem,
            OrigemId = baixaId,
        });

        if (!await SalvarAsync(ct))
        {
            return ResultadoDeTitulo.Conflito<TDto>();
        }

        return await ObterAsync(id, ct);
    }

    public async Task<ResultadoDeTitulo<TDto>> CancelarAsync(Guid id, CancellationToken ct)
    {
        var titulo = await db.Set<TTitulo>().FirstOrDefaultAsync(t => t.Id == id, ct);
        if (titulo is null)
        {
            return ResultadoDeTitulo.NaoEncontrado<TDto>();
        }

        if (!titulo.PodeCancelar)
        {
            return ResultadoDeTitulo.NaoPermitido<TDto>("Só se cancela título aberto e sem baixa.");
        }

        titulo.Cancelar();
        if (!await SalvarAsync(ct))
        {
            return ResultadoDeTitulo.Conflito<TDto>();
        }

        return await ObterAsync(id, ct);
    }

    /// <summary>Numera e grava os títulos de uma vez (ou nenhum) e devolve cada um já completo, na ordem das parcelas.</summary>
    protected async Task<ResultadoDeTitulo<IReadOnlyList<TDto>>> GravarAsync(IReadOnlyList<TTitulo> titulos, CancellationToken ct)
    {
        // Quem já abriu uma transação (a compra, que grava junto com as parcelas) confirma ou desfaz tudo; sem ela, abre a própria.
        await using var propria = db.Database.CurrentTransaction is null ? await db.Database.BeginTransactionAsync(ct) : null;
        // As parcelas seguidas de um lançamento dividem o número; quando a parcela volta a 1, começa outro título.
        TTitulo? anterior = null;
        foreach (var titulo in titulos)
        {
            titulo.Numero = anterior is null || titulo.Parcela <= anterior.Parcela ? await numeracao.ProximoNumeroAsync(TipoDeNumeracao, ct) : anterior.Numero;
            anterior = titulo;
            db.Add(titulo);
        }

        await db.SaveChangesAsync(ct);
        if (propria is not null)
        {
            await propria.CommitAsync(ct);
        }

        var ids = titulos.Select(t => t.Id).ToList();
        db.ChangeTracker.Clear();
        var hoje = Hoje;
        var gravados = await ParaLeitura.Where(t => ids.Contains(t.Id)).OrderBy(t => t.Parcela).ToListAsync(ct);
        return ResultadoDeTitulo.Ok<IReadOnlyList<TDto>>([.. gravados.Select(t => Mapear(t, hoje))]);
    }

    /// <summary>Confere a categoria: existe, está ativa e tem a natureza do título (receita para receber, despesa para pagar).</summary>
    protected async Task<(string Campo, string Erro)?> ConferirCategoriaAsync(Guid? categoriaId, NaturezaFinanceira natureza, CancellationToken ct)
    {
        if (categoriaId is not { } id)
        {
            return null;
        }

        var categoria = await db.CategoriasFinanceiras.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id, ct);
        return categoria switch
        {
            null => ("categoriaFinanceiraId", "A categoria não foi encontrada."),
            { Ativo: false } => ("categoriaFinanceiraId", "A categoria está desativada."),
            _ when categoria.Natureza != natureza => ("categoriaFinanceiraId", natureza == NaturezaFinanceira.Receita ? "Escolha uma categoria de receita." : "Escolha uma categoria de despesa."),
            _ => null,
        };
    }

    protected async Task<bool> SalvarAsync(CancellationToken ct)
    {
        try
        {
            await db.SaveChangesAsync(ct);
            db.ChangeTracker.Clear();
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            // Outra baixa ou cancelamento gravou o mesmo título no meio: nada foi aplicado.
            db.ChangeTracker.Clear();
            return false;
        }
    }

    protected static (bool Ok, Guid Valor) Identificador(string texto) => (Guid.TryParse(texto, out var id), id);

    protected static (bool Ok, StatusDoTitulo Valor) Status(string texto) => (Enum.TryParse<StatusDoTitulo>(texto, true, out var status), status);

    /// <summary>Filtros comuns: status, situação (atrasado ou a vencer), período de vencimento e categoria.</summary>
    protected static MapaDeListagem<TTitulo> ComFiltrosDeTitulo(MapaDeListagem<TTitulo> mapa, DateOnly hoje) => mapa
        .Ordenavel("vencimento", t => t.Vencimento, padrao: true)
        .Ordenavel("numero", t => (t.Numero * 1000) + t.Parcela)
        .Ordenavel("valor", t => t.Valor)
        .Ordenavel("saldo", t => t.Valor - t.ValorBaixado)
        .Ordenavel("status", t => t.Status)
        .Ordenavel("descricao", t => t.Descricao)
        .FiltroIgual("status", t => t.Status, Status)
        .FiltroIgual("categoriaId", t => t.CategoriaFinanceiraId, texto => (Guid.TryParse(texto, out var id), (Guid?)id))
        .Filtro("situacao", texto => texto.Trim().ToLowerInvariant() switch
        {
            "atrasado" => t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento < hoje,
            "a-vencer" => t => (t.Status == StatusDoTitulo.Aberto || t.Status == StatusDoTitulo.Parcial) && t.Vencimento >= hoje,
            _ => throw new ListagemInvalidaException("filtro.situacao", "Um dos filtros tem um valor que não vale. Limpe os filtros e tente de novo."),
        })
        .Filtro("de", texto => { var data = Data("de", texto); return t => t.Vencimento >= data; })
        .Filtro("ate", texto => { var data = Data("ate", texto); return t => t.Vencimento <= data; })
        // O filtro de período da grade do desktop: "de..ate", com qualquer ponta vazia.
        .Filtro("vencimento", texto => { var (de, ate) = PeriodoDeDatas.Ler("vencimento", texto); return t => (de == null || t.Vencimento >= de) && (ate == null || t.Vencimento <= ate); });

    protected static DateOnly Data(string filtro, string texto) =>
        DateOnly.TryParseExact(texto, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data)
            ? data
            : throw new ListagemInvalidaException($"filtro.{filtro}", "Uma das datas do filtro não vale. Escolha a data de novo.");
}

/// <summary>O período que a grade do desktop envia: "aaaa-mm-dd..aaaa-mm-dd", com qualquer das pontas vazia.</summary>
internal static class PeriodoDeDatas
{
    public static (DateOnly? De, DateOnly? Ate) Ler(string filtro, string texto)
    {
        var partes = texto.Split("..", 2);
        return (Ponta(filtro, partes[0]), partes.Length > 1 ? Ponta(filtro, partes[1]) : null);
    }

    private static DateOnly? Ponta(string filtro, string texto) =>
        string.IsNullOrWhiteSpace(texto) ? null
        : DateOnly.TryParseExact(texto.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var data) ? data
        : throw new ListagemInvalidaException($"filtro.{filtro}", "Uma das datas do filtro não vale. Escolha a data de novo.");
}

internal static class Texto
{
    public static string Limitar(string texto, int tamanho) => texto.Length <= tamanho ? texto : texto[..tamanho];
}
