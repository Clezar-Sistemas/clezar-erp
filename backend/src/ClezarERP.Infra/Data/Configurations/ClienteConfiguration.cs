using ClezarERP.Domain.Entities.Pessoas;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class ClienteConfiguration() : PessoaConfiguration<Cliente>("clientes")
{
    public override void Configure(EntityTypeBuilder<Cliente> builder)
    {
        base.Configure(builder);
        builder.Property(c => c.FotoChave).HasMaxLength(200);
    }
}
