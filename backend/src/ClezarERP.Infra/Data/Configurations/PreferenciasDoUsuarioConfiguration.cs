using ClezarERP.Domain.Entities.Identidade;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class PreferenciasDoUsuarioConfiguration : IEntityTypeConfiguration<PreferenciasDoUsuario>
{
    public void Configure(EntityTypeBuilder<PreferenciasDoUsuario> builder)
    {
        builder.ToTable("preferencias_do_usuario");
        builder.Property(p => p.Atalhos).HasColumnType("jsonb").IsRequired();
        builder.HasIndex(p => p.UsuarioId).IsUnique();
        builder.HasOne(p => p.Usuario).WithMany().HasForeignKey(p => p.UsuarioId).OnDelete(DeleteBehavior.Cascade);
    }
}
