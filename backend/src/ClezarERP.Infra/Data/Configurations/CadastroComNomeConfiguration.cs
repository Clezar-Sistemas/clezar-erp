using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Mapeamento comum dos cadastros com nome. Cada cadastro só informa o nome da tabela. O índice único por
/// (empresa, nome em minúsculas) vive na migration, porque o EF não modela índice sobre expressão.
/// </summary>
internal abstract class CadastroComNomeConfiguration<TCadastro>(string tabela) : IEntityTypeConfiguration<TCadastro>
    where TCadastro : CadastroComNome
{
    public void Configure(EntityTypeBuilder<TCadastro> builder)
    {
        builder.ToTable(tabela);
        builder.Property(c => c.Nome).HasMaxLength(100).IsRequired();
        ConfigurarCampos(builder);
    }

    /// <summary>Os campos próprios do cadastro, além do nome. Padrão: não há.</summary>
    protected virtual void ConfigurarCampos(EntityTypeBuilder<TCadastro> builder)
    {
    }
}

internal sealed class MarcaConfiguration() : CadastroComNomeConfiguration<Marca>("marcas");

internal sealed class ColecaoConfiguration() : CadastroComNomeConfiguration<Colecao>("colecoes");

internal sealed class ComposicaoConfiguration() : CadastroComNomeConfiguration<Composicao>("composicoes");

internal sealed class SeloConfiguration() : CadastroComNomeConfiguration<Selo>("selos")
{
    protected override void ConfigurarCampos(EntityTypeBuilder<Selo> builder) => builder.Property(s => s.ImagemChave).HasMaxLength(200);
}
