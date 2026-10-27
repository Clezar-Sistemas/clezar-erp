using ClezarERP.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Data;

public class ClezarDbContext(DbContextOptions<ClezarDbContext> options) : DbContext(options)
{
    public DbSet<Empresa> Empresas => Set<Empresa>();

    public DbSet<Usuario> Usuarios => Set<Usuario>();

    public DbSet<UsuarioEmpresa> UsuariosEmpresas => Set<UsuarioEmpresa>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ClezarDbContext).Assembly);

        // Concorrência otimista em toda entidade: Version vira xmin no Postgres.
        foreach (var entity in modelBuilder.Model.GetEntityTypes()
                     .Where(e => typeof(EntidadeBase).IsAssignableFrom(e.ClrType)))
        {
            modelBuilder.Entity(entity.ClrType).Property(nameof(EntidadeBase.Version)).IsRowVersion();
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var agora = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries<EntidadeBase>().Where(e => e.State == EntityState.Modified))
        {
            entry.Entity.AtualizadoEm = agora;
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
