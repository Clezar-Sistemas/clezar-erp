using System.Linq.Expressions;
using ClezarERP.Application.Financeiro.Bancos;
using ClezarERP.Application.Financeiro.ContasBancarias;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Listagem;
using ClezarERP.Infra.Services.Comum;

namespace ClezarERP.Infra.Services.Financeiro;

public sealed class ContaBancariaService(ClezarDbContext db, IListaDeBancos bancos)
    : CadastroComNomeService<ContaBancaria, ContaBancariaDto, ContaBancariaResumoDto, ContaBancariaRequest>(db), IContaBancariaService
{
    private static readonly MapaDeListagem<ContaBancaria> MapaDeContas = CriarMapaBase()
        .Ordenavel("tipo", c => c.Tipo)
        .FiltroIgual("tipo", c => c.Tipo, ConversoresDeFiltro.Enumeracao<TipoDeConta>);

    protected override MapaDeListagem<ContaBancaria> Mapa => MapaDeContas;

    protected override Expression<Func<ContaBancaria, ContaBancariaResumoDto>> Resumir =>
        c => new(c.Id, c.Nome, c.Tipo, c.BancoNome, c.Agencia, c.Numero, c.Ativo);

    protected override ContaBancariaDto Mapear(ContaBancaria c) =>
        new(c.Id, c.Nome, c.Tipo, c.BancoId, c.BancoNome, c.Agencia, c.Numero, c.SaldoInicial, c.Ativo, c.Version);

    protected override void Aplicar(ContaBancaria registro, ContaBancariaRequest dados)
    {
        registro.Tipo = dados.Tipo;
        registro.SaldoInicial = dados.SaldoInicial;

        // Caixa é dinheiro em espécie: não tem banco, agência nem número.
        var banco = dados.Tipo == TipoDeConta.Caixa;
        registro.BancoId = banco ? null : dados.BancoId;
        registro.BancoNome = banco || dados.BancoId is not { } id ? null : bancos.Obter(id)?.Nome;
        registro.Agencia = banco ? null : Limpar(dados.Agencia);
        registro.Numero = banco ? null : Limpar(dados.Numero);
    }

    protected override Task<bool> ReferenciasValidasAsync(ContaBancariaRequest dados, CancellationToken ct)
    {
        if (dados.Tipo == TipoDeConta.Caixa || dados.BancoId is null)
        {
            return Task.FromResult(dados.Tipo == TipoDeConta.Caixa);
        }

        return Task.FromResult(bancos.Obter(dados.BancoId.Value) is not null);
    }

    private static string? Limpar(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
}
