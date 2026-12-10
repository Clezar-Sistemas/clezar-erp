using ClezarERP.Domain.Entities.Impressao;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class EspelhoDeImpressaoConfiguration() : CadastroComNomeConfiguration<EspelhoDeImpressao>("espelhos_de_impressao")
{
    protected override void ConfigurarCampos(EntityTypeBuilder<EspelhoDeImpressao> builder)
    {
        builder.Property(e => e.Tipo).HasMaxLength(40).IsRequired();
        builder.Property(e => e.Configuracao).HasColumnType("jsonb").IsRequired();
    }
}
