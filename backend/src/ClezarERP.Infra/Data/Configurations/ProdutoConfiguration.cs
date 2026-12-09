using ClezarERP.Domain.Entities.Estoque;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Produto (REF) e seus SKUs. O índice único da referência (por empresa, em minúsculas) vive na migration, porque o EF não
/// modela índice sobre expressão. Nada é apagado em cascata: produto e SKU se desativam.
/// </summary>
internal sealed class ProdutoConfiguration : IEntityTypeConfiguration<Produto>
{
    public void Configure(EntityTypeBuilder<Produto> builder)
    {
        builder.ToTable("produtos", t =>
        {
            t.HasCheckConstraint("ck_produtos_preco_varejo", "preco_varejo >= 0");
            t.HasCheckConstraint("ck_produtos_preco_atacado", "preco_atacado >= 0");
            t.HasCheckConstraint("ck_produtos_custo", "custo is null or custo >= 0");
        });
        builder.Property(p => p.Referencia).HasMaxLength(30).IsRequired();
        builder.Property(p => p.Nome).HasMaxLength(150).IsRequired();
        builder.Property(p => p.PrecoVarejo).HasPrecision(12, 2);
        builder.Property(p => p.PrecoAtacado).HasPrecision(12, 2);
        builder.Property(p => p.Custo).HasPrecision(12, 2);

        builder.HasOne(p => p.Marca).WithMany().HasForeignKey(p => p.MarcaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(p => p.Categoria).WithMany().HasForeignKey(p => p.CategoriaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(p => p.Colecao).WithMany().HasForeignKey(p => p.ColecaoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(p => p.Composicao).WithMany().HasForeignKey(p => p.ComposicaoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(p => p.Grade).WithMany().HasForeignKey(p => p.GradeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Imagens).WithOne().HasForeignKey(i => i.ProdutoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Selos).WithOne().HasForeignKey(s => s.ProdutoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Skus).WithOne(s => s.Produto).HasForeignKey(s => s.ProdutoId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ProdutoImagemConfiguration : IEntityTypeConfiguration<ProdutoImagem>
{
    public void Configure(EntityTypeBuilder<ProdutoImagem> builder)
    {
        builder.ToTable("produto_imagens", t => t.HasCheckConstraint("ck_produto_imagens_ordem", "ordem >= 0"));
        builder.Property(i => i.Chave).HasMaxLength(200).IsRequired();
        builder.Property(i => i.TipoDoArquivo).HasMaxLength(30).IsRequired();
        builder.HasIndex(i => new { i.ProdutoId, i.Ordem });
    }
}

internal sealed class ProdutoSeloConfiguration : IEntityTypeConfiguration<ProdutoSelo>
{
    public void Configure(EntityTypeBuilder<ProdutoSelo> builder)
    {
        builder.ToTable("produto_selos");
        builder.HasOne(s => s.Selo).WithMany().HasForeignKey(s => s.SeloId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(s => new { s.ProdutoId, s.SeloId }).IsUnique();
    }
}

internal sealed class SkuConfiguration : IEntityTypeConfiguration<Sku>
{
    public void Configure(EntityTypeBuilder<Sku> builder)
    {
        builder.ToTable("skus");
        builder.Property(s => s.PrecoVarejo).HasPrecision(12, 2);
        builder.Property(s => s.PrecoAtacado).HasPrecision(12, 2);
        builder.HasOne(s => s.Tamanho).WithMany().HasForeignKey(s => s.TamanhoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(s => new { s.ProdutoId, s.TamanhoId }).IsUnique();
    }
}

internal sealed class SaldoEstoqueConfiguration : IEntityTypeConfiguration<SaldoEstoque>
{
    public void Configure(EntityTypeBuilder<SaldoEstoque> builder)
    {
        // O saldo pode ficar negativo quando a empresa permite vender sem estoque; quem recusa o negativo é o serviço (ADR 0013).
        builder.ToTable("saldos_estoque");
        // Um saldo por SKU (o índice único vem da relação um-para-um).
        builder.HasOne<Sku>().WithOne(s => s.Saldo).HasForeignKey<SaldoEstoque>(x => x.SkuId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class MovimentacaoEstoqueConfiguration : IEntityTypeConfiguration<MovimentacaoEstoque>
{
    public void Configure(EntityTypeBuilder<MovimentacaoEstoque> builder)
    {
        builder.ToTable("movimentacoes_estoque", t => t.HasCheckConstraint("ck_movimentacoes_estoque_quantidade", "quantidade <> 0"));
        builder.Property(m => m.OrigemTipo).HasMaxLength(40);
        builder.HasIndex(m => new { m.OrigemTipo, m.OrigemId });
        builder.Property(m => m.Tipo).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Observacao).HasMaxLength(200);
        builder.HasOne(m => m.Sku).WithMany().HasForeignKey(m => m.SkuId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(m => new { m.SkuId, m.CriadoEm });
    }
}
