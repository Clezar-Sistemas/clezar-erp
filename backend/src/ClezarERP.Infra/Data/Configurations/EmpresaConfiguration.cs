using ClezarERP.Domain.Entities.Identidade;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class EmpresaConfiguration : IEntityTypeConfiguration<Empresa>
{
    public void Configure(EntityTypeBuilder<Empresa> builder)
    {
        builder.ToTable("empresas");
        builder.Property(e => e.Nome).HasMaxLength(200).IsRequired();
        builder.Property(e => e.LogoChave).HasMaxLength(200);
        builder.Property(e => e.Cor).HasMaxLength(7);
        builder.Property(e => e.Whatsapp).HasMaxLength(13);
        builder.Property(e => e.Instagram).HasMaxLength(30);
        builder.Property(e => e.Endereco).HasMaxLength(200);
    }
}
