using ClezarERP.Domain.Entities.Vendas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class ConfiguracaoDeVendasConfiguration : IEntityTypeConfiguration<ConfiguracaoDeVendas>
{
    public void Configure(EntityTypeBuilder<ConfiguracaoDeVendas> builder)
    {
        builder.ToTable("configuracoes_de_vendas", t => t.HasCheckConstraint("ck_configuracoes_de_vendas_dias", "dias_de_alerta_de_encomenda between 0 and 60"));
        builder.Property(c => c.MensagemDeEncomendaParcial).HasMaxLength(500);
        builder.Property(c => c.MensagemDeEncomendaConcluida).HasMaxLength(500);
        builder.Property(c => c.IdentificacaoNoAviso).HasConversion<string>().HasMaxLength(20);

        // Uma linha por empresa.
        builder.HasIndex(c => c.EmpresaId).IsUnique();
    }
}

internal sealed class VendaConfiguration : IEntityTypeConfiguration<Venda>
{
    public void Configure(EntityTypeBuilder<Venda> builder)
    {
        builder.ToTable("vendas", t =>
        {
            t.HasCheckConstraint("ck_vendas_valores", "desconto >= 0 AND total > 0");
            t.HasCheckConstraint("ck_vendas_status", "status IN ('Gerada', 'Cancelada')");
            t.HasCheckConstraint("ck_vendas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
            // Um cliente ou um revendedor; os dois nunca, nenhum é consumidor final.
            t.HasCheckConstraint("ck_vendas_pessoa", "NOT (cliente_id IS NOT NULL AND revendedor_id IS NOT NULL)");
        });

        builder.Property(v => v.Desconto).HasPrecision(14, 2);
        builder.Property(v => v.Total).HasPrecision(14, 2);
        builder.Property(v => v.Observacao).HasMaxLength(1000);
        builder.Property(v => v.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(v => v.Origem).HasConversion<string>().HasMaxLength(20);
        builder.Property(v => v.TipoDePreco).HasConversion<string>().HasMaxLength(20);
        builder.Property(v => v.MotivoDoCancelamento).HasMaxLength(300);
        builder.Ignore(v => v.Subtotal);

        builder.HasOne(v => v.Cliente).WithMany().HasForeignKey(v => v.ClienteId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(v => v.Revendedor).WithMany().HasForeignKey(v => v.RevendedorId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(v => new { v.EmpresaId, v.Data });
        builder.HasIndex(v => new { v.EmpresaId, v.ClienteId });
    }
}

internal sealed class ItemDeVendaConfiguration : IEntityTypeConfiguration<ItemDeVenda>
{
    public void Configure(EntityTypeBuilder<ItemDeVenda> builder)
    {
        builder.ToTable("itens_de_venda", t =>
        {
            t.HasCheckConstraint("ck_itens_de_venda_valores", "quantidade > 0 AND preco_unitario >= 0 AND desconto >= 0 AND total >= 0");
            t.HasCheckConstraint("ck_itens_de_venda_ordem", "ordem >= 1");
        });

        builder.Property(i => i.PrecoUnitario).HasPrecision(14, 2);
        builder.Property(i => i.Desconto).HasPrecision(14, 2);
        builder.Property(i => i.Total).HasPrecision(14, 2);
        builder.Property(i => i.Origem).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(i => i.Venda).WithMany(v => v.Itens).HasForeignKey(i => i.VendaId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(i => i.Sku).WithMany().HasForeignKey(i => i.SkuId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => new { i.VendaId, i.Ordem }).IsUnique();
        builder.HasIndex(i => i.SkuId);
    }
}
