using ClezarERP.Domain.Entities.Plataforma;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>Tabelas da plataforma (administração): globais, sem <c>empresa_id</c> e sem RLS.</summary>
internal sealed class IntegracaoConfiguration : IEntityTypeConfiguration<Integracao>
{
    public void Configure(EntityTypeBuilder<Integracao> builder)
    {
        builder.ToTable("integracoes");
        builder.Property(i => i.Chave).HasMaxLength(60).IsRequired();
        builder.Property(i => i.ValoresJson).IsRequired();
        builder.HasIndex(i => i.Chave).IsUnique();
    }
}

internal sealed class ExecucaoDeJobConfiguration : IEntityTypeConfiguration<ExecucaoDeJob>
{
    public void Configure(EntityTypeBuilder<ExecucaoDeJob> builder)
    {
        builder.ToTable("execucoes_de_job");
        builder.Property(e => e.Chave).HasMaxLength(60).IsRequired();
        builder.Property(e => e.Mensagem).HasMaxLength(500).IsRequired();
        builder.Property(e => e.DisparadoPor).HasMaxLength(100).IsRequired();
        builder.HasIndex(e => new { e.Chave, e.IniciadoEm });
    }
}
