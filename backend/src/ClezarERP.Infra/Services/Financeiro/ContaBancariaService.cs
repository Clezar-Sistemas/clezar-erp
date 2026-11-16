using System.Linq.Expressions;
using ClezarERP.Application.Financeiro.ContasBancarias;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Financeiro;

public sealed class ContaBancariaService(ClezarDbContext db)
    : CadastroComNomeService<ContaBancaria, ContaBancariaDto, ContaBancariaResumoDto, ContaBancariaRequest>(db), IContaBancariaService
{
    private static readonly MapaDeListagem<ContaBancaria> MapaDeContas = CriarMapaBase()
        .Ordenavel("tipo", c => c.Tipo)
        .FiltroIgual("tipo", c => c.Tipo, ConversoresDeFiltro.Enumeracao<TipoDeConta>);

    protected override MapaDeListagem<ContaBancaria> Mapa => MapaDeContas;

    protected override Expression<Func<ContaBancaria, ContaBancariaResumoDto>> Resumir =>
        c => new(c.Id, c.Nome, c.Tipo, c.Banco != null ? c.Banco.Nome : null, c.Agencia, c.Numero, c.Ativo);

    protected override ContaBancariaDto Mapear(ContaBancaria c) =>
        new(c.Id, c.Nome, c.Tipo, c.BancoId, c.Banco?.Nome, c.Agencia, c.Numero, c.SaldoInicial, c.Ativo, c.Version);

    protected override IQueryable<ContaBancaria> ComDetalhes(IQueryable<ContaBancaria> consulta) => consulta.Include(c => c.Banco);

    protected override void Aplicar(ContaBancaria registro, ContaBancariaRequest dados)
    {
        registro.Tipo = dados.Tipo;
        registro.SaldoInicial = dados.SaldoInicial;

        // Caixa é dinheiro em espécie: não tem banco, agência nem número.
        var banco = dados.Tipo == TipoDeConta.Caixa;
        registro.BancoId = banco ? null : dados.BancoId;
        registro.Agencia = banco ? null : Limpar(dados.Agencia);
        registro.Numero = banco ? null : Limpar(dados.Numero);
    }

    protected override async Task<bool> ReferenciasValidasAsync(ContaBancariaRequest dados, CancellationToken ct)
    {
        if (dados.Tipo == TipoDeConta.Caixa || dados.BancoId is null)
        {
            return dados.Tipo == TipoDeConta.Caixa;
        }

        // Carrega rastreado de propósito: o EF liga o banco à conta, e a resposta já sai com o nome dele.
        return await Contexto.Bancos.SingleOrDefaultAsync(b => b.Id == dados.BancoId, ct) is not null;
    }

    private static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
}
