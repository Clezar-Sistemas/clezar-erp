using System.Linq.Expressions;
using ClezarERP.Application.Abstractions;
using ClezarERP.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Data;

public class ClezarDbContext : DbContext
{
    private readonly ITenantContext _tenant;

    public ClezarDbContext(DbContextOptions<ClezarDbContext> options, ITenantContext tenant)
        : this((DbContextOptions)options, tenant)
    {
    }

    protected ClezarDbContext(DbContextOptions options, ITenantContext tenant)
        : base(options)
    {
        _tenant = tenant;
    }

    public DbSet<Empresa> Empresas => Set<Empresa>();

    public DbSet<Usuario> Usuarios => Set<Usuario>();

    public DbSet<UsuarioEmpresa> UsuariosEmpresas => Set<UsuarioEmpresa>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    /// <summary>Empresa da sessão, usada pelo filtro global. Sem empresa, o filtro não retorna nada.</summary>
    internal Guid? EmpresaAtual => _tenant.EmpresaId;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ClezarDbContext).Assembly);

        foreach (var entity in modelBuilder.Model.GetEntityTypes().ToList())
        {
            var tipo = entity.ClrType;

            // Concorrência otimista em toda entidade: Version vira xmin no Postgres.
            if (typeof(EntidadeBase).IsAssignableFrom(tipo))
            {
                modelBuilder.Entity(tipo).Property(nameof(EntidadeBase.Version)).IsRowVersion();
            }

            // Filtro global de tenant em toda entidade de negócio.
            if (typeof(EntidadeTenant).IsAssignableFrom(tipo))
            {
                modelBuilder.Entity(tipo).HasQueryFilter(FiltroDeEmpresa(tipo));
            }
        }
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        AplicarRegrasDeGravacao();
        return base.SaveChangesAsync(cancellationToken);
    }

    public override int SaveChanges()
    {
        AplicarRegrasDeGravacao();
        return base.SaveChanges();
    }

    private LambdaExpression FiltroDeEmpresa(Type tipo)
    {
        var e = Expression.Parameter(tipo, "e");
        var empresaDaEntidade = Expression.Convert(Expression.Property(e, nameof(EntidadeTenant.EmpresaId)), typeof(Guid?));
        var empresaAtual = Expression.Property(Expression.Constant(this), nameof(EmpresaAtual));
        var igual = Expression.Equal(empresaDaEntidade, empresaAtual);
        // Se não há empresa na sessão, empresaAtual é nula e a igualdade nunca é verdadeira.
        var temEmpresa = Expression.NotEqual(empresaAtual, Expression.Constant(null, typeof(Guid?)));
        return Expression.Lambda(Expression.AndAlso(temEmpresa, igual), e);
    }

    private void AplicarRegrasDeGravacao()
    {
        var agora = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries<EntidadeBase>())
        {
            if (entry.State == EntityState.Modified)
            {
                entry.Entity.AtualizadoEm = agora;
            }
        }

        foreach (var entry in ChangeTracker.Entries<EntidadeTenant>()
                     .Where(e => e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var empresa = EmpresaAtual
                ?? throw new InvalidOperationException("Gravação de dado de empresa sem empresa na sessão.");

            if (entry.State == EntityState.Added && entry.Entity.EmpresaId == Guid.Empty)
            {
                entry.Entity.EmpresaId = empresa;
            }

            var original = entry.State == EntityState.Added ? entry.Entity.EmpresaId : entry.OriginalValues.GetValue<Guid>(nameof(EntidadeTenant.EmpresaId));
            if (entry.Entity.EmpresaId != empresa || original != empresa)
            {
                throw new InvalidOperationException("Gravação de dado de outra empresa é proibida.");
            }
        }
    }
}
