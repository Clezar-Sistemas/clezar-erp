using ClezarERP.Domain.Entities.Comum;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class SequenciaNumeracaoConfiguration : IEntityTypeConfiguration<SequenciaNumeracao>
{
    public void Configure(EntityTypeBuilder<SequenciaNumeracao> builder)
    {
        builder.ToTable("sequencias_numeracao", t => t.HasCheckConstraint("ck_sequencias_numeracao_ultimo", "ultimo >= 0"));
        builder.Property(s => s.Tipo).HasMaxLength(30).IsRequired();
        builder.HasIndex(s => new { s.EmpresaId, s.Tipo }).IsUnique();
    }
}
