using ClezarERP.Domain.Entities.Estoque;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Categoria em árvore. O índice único do nome entre irmãs (empresa, pai, nome em minúsculas) vive na migration, porque o EF
/// não modela índice sobre expressão.
/// </summary>
internal sealed class CategoriaConfiguration : IEntityTypeConfiguration<Categoria>
{
    public void Configure(EntityTypeBuilder<Categoria> builder)
    {
        builder.ToTable("categorias", t => t.HasCheckConstraint("ck_categorias_pai_diferente", "parent_id IS NULL OR parent_id <> id"));
        builder.Property(c => c.Nome).HasMaxLength(100).IsRequired();

        // Sem exclusão em cascata: categoria não se apaga, se desativa.
        builder.HasOne<Categoria>().WithMany().HasForeignKey(c => c.ParentId).OnDelete(DeleteBehavior.Restrict);
    }
}
