using ClezarERP.Domain.Entities.Comum;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.ToTable("audit_logs");
        builder.Property(a => a.Entidade).HasMaxLength(100).IsRequired();
        builder.Property(a => a.EntidadeId).HasMaxLength(200).IsRequired();
        builder.Property(a => a.Acao).HasMaxLength(20).IsRequired();
        builder.Property(a => a.Alteracoes).HasColumnType("jsonb").IsRequired();
        builder.HasIndex(a => new { a.EmpresaId, a.CriadoEm });
        builder.HasIndex(a => new { a.Entidade, a.EntidadeId });
    }
}

internal sealed class IdempotencyRecordConfiguration : IEntityTypeConfiguration<IdempotencyRecord>
{
    public void Configure(EntityTypeBuilder<IdempotencyRecord> builder)
    {
        builder.ToTable("idempotency_records");
        builder.Property(r => r.Chave).HasMaxLength(100).IsRequired();
        builder.Property(r => r.HashRequisicao).HasMaxLength(100).IsRequired();
        builder.HasIndex(r => new { r.UsuarioId, r.Chave }).IsUnique();
    }
}
