using ClezarERP.Domain.Entities.Catalogo;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class ModeloDeCatalogoConfiguration() : CadastroComNomeConfiguration<ModeloDeCatalogo>("modelos_de_catalogo")
{
    protected override void ConfigurarCampos(EntityTypeBuilder<ModeloDeCatalogo> builder) => builder.Property(m => m.Documento).HasColumnType("jsonb").IsRequired();
}
