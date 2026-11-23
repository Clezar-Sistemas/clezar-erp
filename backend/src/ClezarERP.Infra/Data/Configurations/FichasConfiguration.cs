using ClezarERP.Domain.Entities.Fichas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class FichaConfiguration : IEntityTypeConfiguration<Ficha>
{
    public void Configure(EntityTypeBuilder<Ficha> builder)
    {
        builder.ToTable("fichas", t =>
        {
            t.HasCheckConstraint("ck_fichas_comissao", "comissao_percentual between 0 and 100");
            t.HasCheckConstraint("ck_fichas_status", "status IN ('Aberta', 'Parcial', 'Finalizada', 'Cancelada')");
            t.HasCheckConstraint("ck_fichas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
        });

        builder.Property(f => f.ComissaoPercentual).HasPrecision(5, 2);
        builder.Property(f => f.Observacao).HasMaxLength(1000);
        builder.Property(f => f.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(f => f.MotivoDoCancelamento).HasMaxLength(300);
        builder.Ignore(f => f.PecasEmPoder);

        builder.HasOne(f => f.Revendedor).WithMany().HasForeignKey(f => f.RevendedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(f => new { f.EmpresaId, f.Status, f.PrazoDeAcerto });
        builder.HasIndex(f => new { f.EmpresaId, f.RevendedorId });
    }
}

internal sealed class ItemDeFichaConfiguration : IEntityTypeConfiguration<ItemDeFicha>
{
    public void Configure(EntityTypeBuilder<ItemDeFicha> builder)
    {
        builder.ToTable("itens_de_ficha", t =>
        {
            t.HasCheckConstraint("ck_itens_de_ficha_quantidades", "enviada > 0 AND vendida >= 0 AND devolvida >= 0 AND transferida >= 0 AND vendida + devolvida + transferida <= enviada");
            t.HasCheckConstraint("ck_itens_de_ficha_preco", "preco_unitario >= 0");
            t.HasCheckConstraint("ck_itens_de_ficha_ordem", "ordem >= 1");
        });

        builder.Property(i => i.PrecoUnitario).HasPrecision(14, 2);
        builder.Ignore(i => i.Saldo);

        builder.HasOne(i => i.Ficha).WithMany(f => f.Itens).HasForeignKey(i => i.FichaId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(i => i.Sku).WithMany().HasForeignKey(i => i.SkuId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => new { i.FichaId, i.Ordem }).IsUnique();
        builder.HasIndex(i => i.SkuId);
    }
}

internal sealed class AcertoDeFichaConfiguration : IEntityTypeConfiguration<AcertoDeFicha>
{
    public void Configure(EntityTypeBuilder<AcertoDeFicha> builder)
    {
        builder.ToTable("acertos_de_ficha");
        builder.Property(a => a.Observacao).HasMaxLength(1000);
        builder.HasOne(a => a.Ficha).WithMany(f => f.Acertos).HasForeignKey(a => a.FichaId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(a => a.FichaId);
        builder.HasIndex(a => a.VendaId);
    }
}

internal sealed class ItemDeAcertoConfiguration : IEntityTypeConfiguration<ItemDeAcerto>
{
    public void Configure(EntityTypeBuilder<ItemDeAcerto> builder)
    {
        builder.ToTable("itens_de_acerto", t => t.HasCheckConstraint("ck_itens_de_acerto_quantidades", "vendida >= 0 AND devolvida >= 0 AND transferida >= 0"));
        builder.HasOne(i => i.Acerto).WithMany(a => a.Itens).HasForeignKey(i => i.AcertoId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<ItemDeFicha>().WithMany().HasForeignKey(i => i.ItemDeFichaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => i.AcertoId);
    }
}
