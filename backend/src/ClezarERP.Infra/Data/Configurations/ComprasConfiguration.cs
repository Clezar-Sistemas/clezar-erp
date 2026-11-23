using ClezarERP.Domain.Entities.Compras;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>Cadastros de apoio de Compras. Nome único por empresa (sem diferenciar maiúsculas), garantido por índice na migration.</summary>
internal sealed class CondicaoDePagamentoConfiguration : CadastroComNomeConfiguration<CondicaoDePagamento>
{
    public CondicaoDePagamentoConfiguration() : base("condicoes_de_pagamento")
    {
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<CondicaoDePagamento> builder) =>
        builder.ToTable("condicoes_de_pagamento", t =>
        {
            t.HasCheckConstraint("ck_condicoes_de_pagamento_parcelas", "numero_de_parcelas between 1 and 60");
            t.HasCheckConstraint("ck_condicoes_de_pagamento_primeiro_vencimento", "primeiro_vencimento_em_dias between 0 and 365");
            t.HasCheckConstraint("ck_condicoes_de_pagamento_intervalo", "intervalo_em_dias between 0 and 365");
        });
}

internal sealed class CompraConfiguration : IEntityTypeConfiguration<Compra>
{
    public void Configure(EntityTypeBuilder<Compra> builder)
    {
        builder.ToTable("compras", t =>
        {
            t.HasCheckConstraint("ck_compras_valores", "desconto >= 0 AND frete >= 0 AND total > 0");
            t.HasCheckConstraint("ck_compras_status", "status IN ('Registrada', 'Cancelada')");
            t.HasCheckConstraint("ck_compras_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
        });

        builder.Property(c => c.DocumentoDoFornecedor).HasMaxLength(60);
        builder.Property(c => c.Desconto).HasPrecision(14, 2);
        builder.Property(c => c.Frete).HasPrecision(14, 2);
        builder.Property(c => c.Total).HasPrecision(14, 2);
        builder.Property(c => c.Observacao).HasMaxLength(1000);
        builder.Property(c => c.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.MotivoDoCancelamento).HasMaxLength(300);
        builder.Ignore(c => c.Subtotal);

        builder.HasOne(c => c.Fornecedor).WithMany().HasForeignKey(c => c.FornecedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.CondicaoDePagamento).WithMany().HasForeignKey(c => c.CondicaoDePagamentoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.CategoriaFinanceira).WithMany().HasForeignKey(c => c.CategoriaFinanceiraId).OnDelete(DeleteBehavior.Restrict);

        // A lista anda por data e por fornecedor.
        builder.HasIndex(c => new { c.EmpresaId, c.Data });
        builder.HasIndex(c => new { c.EmpresaId, c.FornecedorId });
    }
}

internal sealed class ItemDeCompraConfiguration : IEntityTypeConfiguration<ItemDeCompra>
{
    public void Configure(EntityTypeBuilder<ItemDeCompra> builder)
    {
        builder.ToTable("itens_de_compra", t =>
        {
            t.HasCheckConstraint("ck_itens_de_compra_valores", "quantidade > 0 AND valor_unitario >= 0 AND total >= 0");
            t.HasCheckConstraint("ck_itens_de_compra_ordem", "ordem >= 1");
        });

        builder.Property(i => i.Descricao).HasMaxLength(200).IsRequired();
        builder.Property(i => i.Unidade).HasMaxLength(10).IsRequired();
        builder.Property(i => i.Quantidade).HasPrecision(14, 3);
        builder.Property(i => i.ValorUnitario).HasPrecision(14, 4);
        builder.Property(i => i.Total).HasPrecision(14, 2);

        builder.HasOne(i => i.Compra).WithMany(c => c.Itens).HasForeignKey(i => i.CompraId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(i => new { i.CompraId, i.Ordem }).IsUnique();
    }
}
