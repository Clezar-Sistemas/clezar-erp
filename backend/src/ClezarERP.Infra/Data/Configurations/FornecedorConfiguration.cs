using ClezarERP.Domain.Entities.Pessoas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class FornecedorConfiguration : IEntityTypeConfiguration<Fornecedor>
{
    public void Configure(EntityTypeBuilder<Fornecedor> builder)
    {
        builder.ToTable("fornecedores", t =>
        {
            t.HasCheckConstraint("ck_fornecedores_documento", "documento IS NULL OR documento ~ '^([0-9]{11}|[0-9]{14})$'");
            t.HasCheckConstraint("ck_fornecedores_telefone", "telefone IS NULL OR telefone ~ '^[0-9]{10,11}$'");
            t.HasCheckConstraint("ck_fornecedores_cep", "cep IS NULL OR cep ~ '^[0-9]{8}$'");
            t.HasCheckConstraint(
                "ck_fornecedores_localizacao",
                "(latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)");
        });

        builder.Property(c => c.Nome).HasMaxLength(200).IsRequired();
        builder.Property(c => c.Documento).HasMaxLength(14);
        builder.Property(c => c.Telefone).HasMaxLength(11);
        builder.Property(c => c.Email).HasMaxLength(200);
        builder.Property(c => c.Cep).HasMaxLength(8);
        builder.Property(c => c.Logradouro).HasMaxLength(200);
        builder.Property(c => c.Numero).HasMaxLength(20);
        builder.Property(c => c.Complemento).HasMaxLength(100);
        builder.Property(c => c.Bairro).HasMaxLength(100);
        builder.Property(c => c.Cidade).HasMaxLength(100);
        builder.Property(c => c.Uf).HasMaxLength(2);
        builder.Property(c => c.Observacao).HasMaxLength(1000);

        // Documento único por empresa, só quando informado (vários fornecedores sem documento são normais).
        builder.HasIndex(c => new { c.EmpresaId, c.Documento }).IsUnique().HasFilter("documento IS NOT NULL");
        builder.HasIndex(c => new { c.EmpresaId, c.Nome });
    }
}
