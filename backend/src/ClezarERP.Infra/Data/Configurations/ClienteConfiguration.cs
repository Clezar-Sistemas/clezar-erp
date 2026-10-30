using ClezarERP.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class ClienteConfiguration : IEntityTypeConfiguration<Cliente>
{
    public void Configure(EntityTypeBuilder<Cliente> builder)
    {
        builder.ToTable("clientes", t =>
        {
            t.HasCheckConstraint("ck_clientes_documento", "documento IS NULL OR documento ~ '^([0-9]{11}|[0-9]{14})$'");
            t.HasCheckConstraint("ck_clientes_telefone", "telefone IS NULL OR telefone ~ '^[0-9]{10,11}$'");
            t.HasCheckConstraint("ck_clientes_cep", "cep IS NULL OR cep ~ '^[0-9]{8}$'");
            t.HasCheckConstraint(
                "ck_clientes_localizacao",
                "(latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)");
            t.HasCheckConstraint("ck_clientes_revendedora_atacado", "NOT eh_revendedora OR tipo_de_preco = 'Atacado'");
        });

        builder.Property(c => c.Nome).HasMaxLength(200).IsRequired();
        builder.Property(c => c.TipoDePreco).HasConversion<string>().HasMaxLength(20);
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

        // Documento único por empresa, só quando informado (vários clientes sem documento são normais).
        builder.HasIndex(c => new { c.EmpresaId, c.Documento }).IsUnique().HasFilter("documento IS NOT NULL");
        builder.HasIndex(c => new { c.EmpresaId, c.Nome });
    }
}
