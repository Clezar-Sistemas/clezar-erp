using ClezarERP.Domain.Entities.Vendas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class ConfiguracaoDeVendasConfiguration : IEntityTypeConfiguration<ConfiguracaoDeVendas>
{
    public void Configure(EntityTypeBuilder<ConfiguracaoDeVendas> builder)
    {
        builder.ToTable("configuracoes_de_vendas", t => t.HasCheckConstraint("ck_configuracoes_de_vendas_dias", "dias_de_alerta_de_encomenda between 0 and 60"));
        builder.Property(c => c.MensagemDeEncomendaParcial).HasMaxLength(500);
        builder.Property(c => c.MensagemDeEncomendaConcluida).HasMaxLength(500);

        // Uma linha por empresa.
        builder.HasIndex(c => c.EmpresaId).IsUnique();
    }
}
