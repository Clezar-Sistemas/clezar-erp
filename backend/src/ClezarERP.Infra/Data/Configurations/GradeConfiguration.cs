using ClezarERP.Domain.Entities.Estoque;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Grade e seus tamanhos. Os índices únicos por nome (grade por empresa; tamanho por grade, em minúsculas) vivem na
/// migration, porque o EF não modela índice sobre expressão.
/// </summary>
internal sealed class GradeConfiguration : IEntityTypeConfiguration<Grade>
{
    public void Configure(EntityTypeBuilder<Grade> builder)
    {
        builder.ToTable("grades");
        builder.Property(g => g.Nome).HasMaxLength(100).IsRequired();

        // Sem exclusão em cascata: grade não se apaga, se desativa; o tamanho sai por pedido explícito do serviço.
        builder.HasMany(g => g.Tamanhos).WithOne().HasForeignKey(t => t.GradeId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class TamanhoConfiguration : IEntityTypeConfiguration<Tamanho>
{
    public void Configure(EntityTypeBuilder<Tamanho> builder)
    {
        builder.ToTable("tamanhos", t => t.HasCheckConstraint("ck_tamanhos_ordem", "ordem >= 0"));
        builder.Property(t => t.Nome).HasMaxLength(20).IsRequired();
        builder.HasIndex(t => new { t.GradeId, t.Ordem });
    }
}
