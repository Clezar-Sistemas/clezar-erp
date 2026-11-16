using ClezarERP.Domain.Entities.Comum;
using ClezarERP.Domain.Entities.Estoque;
using ClezarERP.Domain.Entities.Financeiro;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Mapeamento comum das categorias em árvore. Cada categoria só informa o nome da tabela (e acrescenta o que for só dela). O índice
/// único do nome entre irmãs (empresa, pai, nome em minúsculas) vive na migration, porque o EF não modela índice sobre expressão.
/// </summary>
internal abstract class CategoriaEmArvoreConfiguration<TCategoria>(string tabela) : IEntityTypeConfiguration<TCategoria>
    where TCategoria : CategoriaEmArvore
{
    public void Configure(EntityTypeBuilder<TCategoria> builder)
    {
        builder.ToTable(tabela, t =>
        {
            t.HasCheckConstraint($"ck_{tabela}_pai_diferente", "parent_id IS NULL OR parent_id <> id");
            ConfigurarTabela(t);
        });
        builder.Property(c => c.Nome).HasMaxLength(100).IsRequired();

        // Sem exclusão em cascata: categoria não se apaga, se desativa.
        builder.HasOne<TCategoria>().WithMany().HasForeignKey(c => c.ParentId).OnDelete(DeleteBehavior.Restrict);

        ConfigurarCampos(builder);
    }

    /// <summary>Restrições da tabela próprias da categoria. Padrão: não há.</summary>
    protected virtual void ConfigurarTabela(TableBuilder<TCategoria> tabela)
    {
    }

    /// <summary>Os campos próprios da categoria, além dos da árvore. Padrão: não há.</summary>
    protected virtual void ConfigurarCampos(EntityTypeBuilder<TCategoria> builder)
    {
    }
}

internal sealed class CategoriaConfiguration() : CategoriaEmArvoreConfiguration<Categoria>("categorias");

internal sealed class CategoriaFinanceiraConfiguration() : CategoriaEmArvoreConfiguration<CategoriaFinanceira>("categorias_financeiras")
{
    protected override void ConfigurarCampos(EntityTypeBuilder<CategoriaFinanceira> builder) =>
        builder.Property(c => c.Natureza).HasConversion<string>().HasMaxLength(20);
}
