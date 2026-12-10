using ClezarERP.Application.Vendas.Registros;
using ClezarERP.Domain.Entities.Financeiro;
using ClezarERP.Domain.Entities.Vendas;
using ClezarERP.Infra.Data;
using ClezarERP.Infra.Services.Comum;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Services.Vendas;

/// <summary>Corrige o que numa venda não move peça nem dinheiro.</summary>
public sealed class EdicaoDeVendaService(ClezarDbContext db, IVendaService vendas, TimeProvider relogio) : IEdicaoDeVendaService
{
    public async Task<ResultadoDeVenda<VendaDto>> EditarAsync(Guid id, EdicaoDeVendaRequest dados, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(dados);

        if (dados.Data > RelogioDoBrasil.Hoje(relogio))
        {
            return ResultadoDeVenda.Invalido<VendaDto>("data", "A data da venda não pode ser no futuro.");
        }

        if (dados.Observacao is { Length: > 1000 })
        {
            return ResultadoDeVenda.Invalido<VendaDto>("observacao", "A observação tem no máximo 1000 letras.");
        }

        var venda = await db.Vendas.FirstOrDefaultAsync(v => v.Id == id, ct);
        if (venda is null)
        {
            return ResultadoDeVenda.NaoEncontrado<VendaDto>();
        }

        if (venda.Status != StatusDaVenda.Gerada)
        {
            return ResultadoDeVenda.NaoPermitido<VendaDto>("A venda está cancelada.");
        }

        if (venda.Version != dados.Versao)
        {
            return ResultadoDeVenda.Conflito<VendaDto>();
        }

        if (venda.ClienteId != dados.ClienteId)
        {
            if (venda.Origem is not (OrigemDaVenda.Balcao or OrigemDaVenda.WhatsApp))
            {
                return ResultadoDeVenda.NaoPermitido<VendaDto>("A venda de ficha ou de encomenda é de quem está no documento.");
            }

            if (dados.ClienteId is { } cliente && !await db.Clientes.AnyAsync(c => c.Id == cliente && c.Ativo, ct))
            {
                return ResultadoDeVenda.Invalido<VendaDto>("clienteId", "O cliente não foi encontrado ou está desativado.");
            }

            var titulos = await db.ContasAReceber.Where(t => t.OrigemTipo == Venda.OrigemDosTitulos && t.OrigemId == id).ToListAsync(ct);
            if (dados.ClienteId is null && titulos.Any(t => t.OperadoraId == null && t.Status is StatusDoTitulo.Aberto or StatusDoTitulo.Parcial))
            {
                return ResultadoDeVenda.Invalido<VendaDto>("clienteId", "Há valor a receber desta venda: informe de quem.");
            }

            titulos.ForEach(t => t.ClienteId = dados.ClienteId);
            venda.ClienteId = dados.ClienteId;
        }

        venda.Data = dados.Data;
        venda.Observacao = string.IsNullOrWhiteSpace(dados.Observacao) ? null : dados.Observacao.Trim();
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return ResultadoDeVenda.Conflito<VendaDto>();
        }

        db.ChangeTracker.Clear();
        return await vendas.ObterAsync(id, ct);
    }
}
