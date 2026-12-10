using ClezarERP.Domain.Entities.Encomendas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class EncomendaConfiguration : IEntityTypeConfiguration<Encomenda>
{
    public void Configure(EntityTypeBuilder<Encomenda> builder)
    {
        builder.ToTable("encomendas", t =>
        {
            t.HasCheckConstraint("ck_encomendas_status", "status IN ('Aberta', 'EmProducao', 'Pronta', 'Entregue', 'Cancelada')");
            t.HasCheckConstraint("ck_encomendas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
        });

        builder.Property(e => e.Observacao).HasMaxLength(1000);
        builder.Property(e => e.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(e => e.MotivoDoCancelamento).HasMaxLength(300);
        builder.Ignore(e => e.Total);

        builder.HasOne(e => e.Cliente).WithMany().HasForeignKey(e => e.ClienteId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(e => new { e.EmpresaId, e.Status, e.PrevisaoDeEntrega });
        builder.HasIndex(e => new { e.EmpresaId, e.ClienteId });
    }
}

internal sealed class ItemDeEncomendaConfiguration : IEntityTypeConfiguration<ItemDeEncomenda>
{
    public void Configure(EntityTypeBuilder<ItemDeEncomenda> builder)
    {
        builder.ToTable("itens_de_encomenda", t =>
        {
            // A entrega nunca passa do fabricado, e o fabricado nunca passa do pedido.
            t.HasCheckConstraint("ck_itens_de_encomenda_quantidades", "solicitada > 0 AND fabricada >= 0 AND entregue >= 0 AND entregue <= fabricada AND fabricada <= solicitada");
            t.HasCheckConstraint("ck_itens_de_encomenda_do_estoque", "NOT do_estoque OR fabricada = solicitada");
            t.HasCheckConstraint("ck_itens_de_encomenda_preco", "preco_unitario >= 0");
            t.HasCheckConstraint("ck_itens_de_encomenda_ordem", "ordem >= 1");
            t.HasCheckConstraint("ck_itens_de_encomenda_sob_medida", "sku_id IS NOT NULL OR (descricao IS NOT NULL AND NOT do_estoque)");
        });

        builder.Property(i => i.PrecoUnitario).HasPrecision(14, 2);
        builder.Property(i => i.Descricao).HasMaxLength(200);
        builder.Property(i => i.TamanhoLivre).HasMaxLength(40);
        builder.Property(i => i.Observacao).HasMaxLength(300);
        builder.Ignore(i => i.Disponivel);
        builder.Ignore(i => i.Total);

        builder.HasOne(i => i.Encomenda).WithMany(e => e.Itens).HasForeignKey(i => i.EncomendaId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(i => i.Sku).WithMany().HasForeignKey(i => i.SkuId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => new { i.EncomendaId, i.Ordem }).IsUnique();
        builder.HasIndex(i => i.SkuId);
    }
}
