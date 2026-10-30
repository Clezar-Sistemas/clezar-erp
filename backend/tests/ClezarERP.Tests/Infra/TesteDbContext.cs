using ClezarERP.Application.Comum.Abstractions;
using ClezarERP.Domain.Comum;
using ClezarERP.Domain.Numeracao;
using ClezarERP.Infra.Data;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Tests.Infra;

/// <summary>Entidade de negócio fictícia, só para provar o isolamento enquanto os módulos reais não existem.</summary>
public class Anotacao : EntidadeTenant
{
    public string Texto { get; set; } = "";

    public string? Categoria { get; set; }

    public int Prioridade { get; set; }
}

/// <summary>Documento numerado fictício, para provar a unicidade (empresa, número) sem depender dos módulos reais.</summary>
public class Pedido : EntidadeTenant, IEntidadeNumerada
{
    public long Numero { get; set; }
}

public sealed class TesteDbContext(DbContextOptions<TesteDbContext> options, ITenantContext tenant)
    : ClezarDbContext(options, tenant)
{
    public DbSet<Anotacao> Anotacoes => Set<Anotacao>();

    public DbSet<Pedido> Pedidos => Set<Pedido>();
}
