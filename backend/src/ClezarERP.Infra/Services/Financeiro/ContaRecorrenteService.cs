using System.Linq.Expressions;
using ClezarERP.Application.Financeiro.ContasRecorrentes;
using ClezarERP.Application.Financeiro.Titulos;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

/// <summary>
/// O cadastro das despesas que se repetem todo mês e a geração das contas a pagar de cada mês. A geração anda mês a mês de onde parou
/// (<see cref="ContaRecorrente.UltimaCompetencia"/>) até o mês pedido; cada título sai ligado à conta recorrente (origem), e o marco só
/// avança depois que o título foi gravado, então rodar de novo ou depois de uma falha não duplica nem pula mês.
/// </summary>
public sealed class ContaRecorrenteService(ClezarDbContext contexto, IContaPagarService contasAPagar, TimeProvider relogio)
    : CadastroComNomeService<ContaRecorrente, ContaRecorrenteDto, ContaRecorrenteResumoDto, ContaRecorrenteRequest>(contexto), IContaRecorrenteService
{
    /// <summary>Em quantos meses seguidos uma geração anda no máximo, por conta: protege de um início distante no passado gerar anos de uma vez.</summary>
    private const int MaximoDeMesesPorConta = 24;

    public const string Origem = "ContaRecorrente";

    private static readonly MapaDeListagem<ContaRecorrente> MapaDeContas = CriarMapaBase()
        .Ordenavel("valor", c => c.Valor)
        .Ordenavel("dia", c => c.DiaDoVencimento)
        .Ordenavel("categoria", c => c.CategoriaFinanceira.Nome);

    protected override MapaDeListagem<ContaRecorrente> Mapa => MapaDeContas;

    protected override Expression<Func<ContaRecorrente, ContaRecorrenteResumoDto>> Resumir =>
        c => new(c.Id, c.Nome, c.Valor, c.DiaDoVencimento, c.Fornecedor != null ? c.Fornecedor.Nome : null, c.CategoriaFinanceira.Nome, c.Inicio, c.Fim, c.UltimaCompetencia, c.Ativo);

    protected override bool RecarregarAoSalvar => true;

    protected override IQueryable<ContaRecorrente> ComDetalhes(IQueryable<ContaRecorrente> consulta) => consulta.Include(c => c.Fornecedor).Include(c => c.CategoriaFinanceira);

    protected override ContaRecorrenteDto Mapear(ContaRecorrente c) =>
        new(c.Id, c.Nome, c.Valor, c.DiaDoVencimento, c.FornecedorId, c.Fornecedor?.Nome, c.CategoriaFinanceiraId, c.CategoriaFinanceira.Nome, c.Inicio, c.Fim, c.UltimaCompetencia, c.Observacao, c.Ativo, c.Version);

    protected override void Aplicar(ContaRecorrente registro, ContaRecorrenteRequest dados)
    {
        registro.Valor = dados.Valor;
        registro.DiaDoVencimento = dados.DiaDoVencimento;
        registro.FornecedorId = dados.FornecedorId;
        registro.CategoriaFinanceiraId = dados.CategoriaFinanceiraId;
        registro.Inicio = Mes(dados.Inicio);
        registro.Fim = dados.Fim is { } fim ? Mes(fim) : null;
        registro.Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim();
    }

    protected override async Task<bool> ReferenciasValidasAsync(ContaRecorrenteRequest dados, CancellationToken ct)
    {
        var categoria = await Contexto.CategoriasFinanceiras.AsNoTracking().FirstOrDefaultAsync(c => c.Id == dados.CategoriaFinanceiraId, ct);
        if (categoria is not { Ativo: true, Natureza: NaturezaFinanceira.Despesa })
        {
            return false;
        }

        return dados.FornecedorId is not { } fornecedorId || await Contexto.Fornecedores.AnyAsync(f => f.Id == fornecedorId && f.Ativo, ct);
    }

    public async Task<ResultadoDeTitulo<GeracaoDeRecorrentesDto>> GerarAsync(DateOnly? ate, CancellationToken ct)
    {
        var hoje = RelogioDoBrasil.Hoje(relogio);
        var alvo = Mes(ate ?? hoje);
        if (alvo > Mes(hoje).AddMonths(12))
        {
            return ResultadoDeTitulo.Invalido<GeracaoDeRecorrentesDto>("ate", "Dá para gerar no máximo até 12 meses à frente.");
        }

        var ids = await Contexto.ContasRecorrentes.AsNoTracking().Where(c => c.Ativo && c.Inicio <= alvo).OrderBy(c => c.Nome).Select(c => c.Id).ToListAsync(ct);
        var gerados = 0;
        var comFalha = 0;
        foreach (var id in ids)
        {
            // Cada gravação limpa o rastreamento do contexto: a conta se lê de novo a cada mês.
            while (true)
            {
                var conta = await Contexto.ContasRecorrentes.FirstOrDefaultAsync(c => c.Id == id, ct);
                if (conta is null || ProximoMes(conta, alvo) is not { } mes)
                {
                    break;
                }

                var vencimento = conta.VencimentoEm(mes.Year, mes.Month);
                var criado = await contasAPagar.CriarDeOrigemAsync(
                    new ContaPagarRequest(conta.FornecedorId, conta.Nome, conta.Valor, 1, vencimento, vencimento, null, conta.CategoriaFinanceiraId, conta.Observacao),
                    Origem,
                    conta.Id,
                    ct);
                if (!criado.Sucesso)
                {
                    comFalha++;
                    break;
                }

                gerados++;
                var atual = await Contexto.ContasRecorrentes.FirstAsync(c => c.Id == id, ct);
                atual.UltimaCompetencia = mes;
                await Contexto.SaveChangesAsync(ct);
                Contexto.ChangeTracker.Clear();
            }
        }

        return ResultadoDeTitulo.Ok(new GeracaoDeRecorrentesDto(gerados, ids.Count, alvo, comFalha));
    }

    /// <summary>O próximo mês a gerar: o seguinte ao último gerado (ou o início), enquanto não passa do mês pedido nem do fim da conta nem do limite por geração.</summary>
    private static DateOnly? ProximoMes(ContaRecorrente conta, DateOnly alvo)
    {
        var mes = conta.UltimaCompetencia is { } ultima ? ultima.AddMonths(1) : conta.Inicio;
        if (mes > alvo || (conta.Fim is { } fim && mes > fim))
        {
            return null;
        }

        // Um início muito antigo não gera anos de uma vez: começa nos últimos meses do limite.
        var maisAntigoPermitido = alvo.AddMonths(1 - MaximoDeMesesPorConta);
        return conta.UltimaCompetencia is null && mes < maisAntigoPermitido ? maisAntigoPermitido : mes;
    }

    private static DateOnly Mes(DateOnly data) => new(data.Year, data.Month, 1);
}
