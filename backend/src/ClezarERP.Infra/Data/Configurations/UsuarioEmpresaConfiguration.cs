using ClezarERP.Domain.Entities.Identidade;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class UsuarioEmpresaConfiguration : IEntityTypeConfiguration<UsuarioEmpresa>
{
    public void Configure(EntityTypeBuilder<UsuarioEmpresa> builder)
    {
        builder.ToTable("usuarios_empresas");
        builder.HasKey(x => new { x.UsuarioId, x.EmpresaId });
        builder.HasOne(x => x.Usuario).WithMany(u => u.Empresas).HasForeignKey(x => x.UsuarioId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.Empresa).WithMany(e => e.Usuarios).HasForeignKey(x => x.EmpresaId).OnDelete(DeleteBehavior.Cascade);
    }
}
