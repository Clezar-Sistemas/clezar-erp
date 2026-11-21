using ClezarERP.Domain.Entities.Financeiro;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Mapeamento comum dos títulos (a base não vira tabela, como em Pessoa): cada um só informa o nome da tabela e acrescenta o que
/// é só dele. Valores em duas casas; o banco recusa o que a regra não permite (saldo negativo, parcela fora do total).
/// </summary>
internal abstract class TituloConfiguration<TTitulo>(string tabela) : IEntityTypeConfiguration<TTitulo>
    where TTitulo : Titulo
{
    public void Configure(EntityTypeBuilder<TTitulo> builder)
    {
        builder.ToTable(tabela, t =>
        {
            t.HasCheckConstraint($"ck_{tabela}_valor", "valor > 0");
            t.HasCheckConstraint($"ck_{tabela}_baixado", "valor_baixado >= 0 AND valor_baixado <= valor");
            t.HasCheckConstraint($"ck_{tabela}_parcela", "total_de_parcelas >= 1 AND parcela BETWEEN 1 AND total_de_parcelas");
            t.HasCheckConstraint($"ck_{tabela}_status", "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado')");
            ConfigurarTabela(t);
        });

        builder.Property(c => c.Descricao).HasMaxLength(200).IsRequired();
        builder.Property(c => c.Valor).HasPrecision(14, 2);
        builder.Property(c => c.ValorBaixado).HasPrecision(14, 2);
        builder.Property(c => c.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.OrigemTipo).HasMaxLength(40);
        builder.Property(c => c.Observacao).HasMaxLength(1000);
        builder.Ignore(c => c.Saldo);
        builder.Ignore(c => c.PodeCancelar);
        builder.Ignore(c => c.Natureza);

        builder.HasOne(c => c.CategoriaFinanceira).WithMany().HasForeignKey(c => c.CategoriaFinanceiraId).OnDelete(DeleteBehavior.Restrict);

        // As listas e a agenda andam por vencimento dentro de cada situação.
        builder.HasIndex(c => new { c.EmpresaId, c.Status, c.Vencimento });
        builder.HasIndex(c => new { c.EmpresaId, c.OrigemTipo, c.OrigemId });

        ConfigurarCampos(builder);
    }

    protected virtual void ConfigurarTabela(TableBuilder<TTitulo> tabela)
    {
    }

    protected virtual void ConfigurarCampos(EntityTypeBuilder<TTitulo> builder)
    {
    }
}

internal sealed class ContaReceberConfiguration() : TituloConfiguration<ContaReceber>("contas_a_receber")
{
    protected override void ConfigurarTabela(TableBuilder<ContaReceber> tabela)
    {
        // Um cliente ou um revendedor, nunca os dois nem nenhum.
        tabela.HasCheckConstraint("ck_contas_a_receber_pessoa", "(cliente_id IS NULL) <> (revendedor_id IS NULL)");
        tabela.HasCheckConstraint("ck_contas_a_receber_taxa", "taxa_percentual IS NULL OR taxa_percentual BETWEEN 0 AND 100");
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<ContaReceber> builder)
    {
        builder.Property(c => c.Bandeira).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.TaxaPercentual).HasPrecision(5, 2);
        builder.Property(c => c.ValorLiquidoPrevisto).HasPrecision(14, 2);
        builder.HasOne(c => c.Cliente).WithMany().HasForeignKey(c => c.ClienteId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Revendedor).WithMany().HasForeignKey(c => c.RevendedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.MeioDePagamento).WithMany().HasForeignKey(c => c.MeioDePagamentoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(c => c.Baixas).WithOne(b => b.ContaReceber).HasForeignKey(b => b.ContaReceberId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ContaPagarConfiguration() : TituloConfiguration<ContaPagar>("contas_a_pagar")
{
    protected override void ConfigurarCampos(EntityTypeBuilder<ContaPagar> builder)
    {
        builder.HasOne(c => c.Fornecedor).WithMany().HasForeignKey(c => c.FornecedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(c => c.Baixas).WithOne(b => b.ContaPagar).HasForeignKey(b => b.ContaPagarId).OnDelete(DeleteBehavior.Restrict);
    }
}

/// <summary>Mapeamento comum das baixas (a base não vira tabela). Histórico: nada é apagado em cascata.</summary>
internal abstract class BaixaConfiguration<TBaixa>(string tabela) : IEntityTypeConfiguration<TBaixa>
    where TBaixa : Baixa
{
    public void Configure(EntityTypeBuilder<TBaixa> builder)
    {
        builder.ToTable(tabela, t =>
        {
            t.HasCheckConstraint($"ck_{tabela}_valor", "valor > 0");
            t.HasCheckConstraint($"ck_{tabela}_acrescimos", "juros >= 0 AND multa >= 0 AND desconto >= 0");
            ConfigurarTabela(t);
        });

        builder.Property(b => b.Valor).HasPrecision(14, 2);
        builder.Property(b => b.Juros).HasPrecision(14, 2);
        builder.Property(b => b.Multa).HasPrecision(14, 2);
        builder.Property(b => b.Desconto).HasPrecision(14, 2);
        builder.Property(b => b.Observacao).HasMaxLength(500);
        builder.Ignore(b => b.ValorMovimentado);
        builder.HasOne(b => b.ContaBancaria).WithMany().HasForeignKey(b => b.ContaBancariaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(b => b.MeioDePagamento).WithMany().HasForeignKey(b => b.MeioDePagamentoId).OnDelete(DeleteBehavior.Restrict);

        ConfigurarCampos(builder);
    }

    protected virtual void ConfigurarTabela(TableBuilder<TBaixa> tabela)
    {
    }

    protected virtual void ConfigurarCampos(EntityTypeBuilder<TBaixa> builder)
    {
    }
}

internal sealed class BaixaDeReceberConfiguration() : BaixaConfiguration<BaixaDeReceber>("baixas_de_receber")
{
    protected override void ConfigurarTabela(TableBuilder<BaixaDeReceber> tabela) =>
        tabela.HasCheckConstraint("ck_baixas_de_receber_taxa", "taxa >= 0");

    protected override void ConfigurarCampos(EntityTypeBuilder<BaixaDeReceber> builder) =>
        builder.Property(b => b.Taxa).HasPrecision(14, 2);
}

internal sealed class BaixaDePagarConfiguration() : BaixaConfiguration<BaixaDePagar>("baixas_de_pagar");

internal sealed class LancamentoDeContaConfiguration : IEntityTypeConfiguration<LancamentoDeConta>
{
    public void Configure(EntityTypeBuilder<LancamentoDeConta> builder)
    {
        builder.ToTable("lancamentos_de_conta", t => t.HasCheckConstraint("ck_lancamentos_de_conta_valor", "valor <> 0"));
        builder.Property(l => l.Valor).HasPrecision(14, 2);
        builder.Property(l => l.Tipo).HasConversion<string>().HasMaxLength(20);
        builder.Property(l => l.Descricao).HasMaxLength(200).IsRequired();
        builder.Property(l => l.OrigemTipo).HasMaxLength(40);
        builder.HasOne(l => l.ContaBancaria).WithMany().HasForeignKey(l => l.ContaBancariaId).OnDelete(DeleteBehavior.Restrict);

        // O extrato anda por conta e data; a baixa e a transferência se acham pela origem.
        builder.HasIndex(l => new { l.EmpresaId, l.ContaBancariaId, l.Data });
        builder.HasIndex(l => new { l.EmpresaId, l.OrigemTipo, l.OrigemId });
    }
}
