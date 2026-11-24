using ClezarERP.Domain.Entities.Pessoas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class RevendedorConfiguration() : PessoaConfiguration<Revendedor>("revendedores")
{
    public override void Configure(EntityTypeBuilder<Revendedor> builder)
    {
        base.Configure(builder);
        builder.Property(r => r.ComissaoPadrao).HasPrecision(5, 2);
        builder.ToTable("revendedores", t => t.HasCheckConstraint("ck_revendedores_comissao_padrao", "comissao_padrao IS NULL OR comissao_padrao between 0 and 100"));
    }
}
