using ClezarERP.Domain.Entities.Financeiro;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

/// <summary>
/// Cadastros de apoio do Financeiro. Os da empresa têm nome único por empresa (sem diferenciar maiúsculas), garantido por índice na
/// migration, porque o EF não modela índice sobre expressão. Enumerações são gravadas pelo nome.
/// </summary>
internal sealed class ContaBancariaConfiguration : CadastroComNomeConfiguration<ContaBancaria>
{
    public ContaBancariaConfiguration() : base("contas_bancarias")
    {
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<ContaBancaria> builder)
    {
        builder.Property(c => c.Tipo).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.Agencia).HasMaxLength(10);
        builder.Property(c => c.Numero).HasMaxLength(20);
        builder.Property(c => c.SaldoInicial).HasPrecision(14, 2);
        builder.Property(c => c.BancoNome).HasMaxLength(150);
    }
}

internal sealed class MeioDePagamentoConfiguration : CadastroComNomeConfiguration<MeioDePagamento>
{
    public MeioDePagamentoConfiguration() : base("meios_de_pagamento")
    {
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<MeioDePagamento> builder)
    {
        builder.ToTable("meios_de_pagamento", t =>
        {
            t.HasCheckConstraint("ck_meios_de_pagamento_prazo", "prazo_em_dias_uteis between 0 and 365");
            t.HasCheckConstraint("ck_meios_de_pagamento_parcelas", "not aceita_parcelas or tipo in ('CartaoDeCredito', 'Boleto')");
        });
        builder.Property(m => m.Tipo).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.QuemPagaATaxa).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Modo).HasConversion<string>().HasMaxLength(20);
        builder.HasOne(m => m.ContaBancaria).WithMany().HasForeignKey(m => m.ContaBancariaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(m => m.Operadora).WithMany().HasForeignKey(m => m.OperadoraId).OnDelete(DeleteBehavior.Restrict);

        // As taxas são parte do meio: nunca existem soltas.
        builder.HasMany(m => m.Taxas).WithOne().HasForeignKey(t => t.MeioDePagamentoId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class TaxaDeCartaoConfiguration : IEntityTypeConfiguration<TaxaDeCartao>
{
    public void Configure(EntityTypeBuilder<TaxaDeCartao> builder)
    {
        builder.ToTable("taxas_de_cartao", t =>
        {
            t.HasCheckConstraint("ck_taxas_de_cartao_percentual", "taxa_percentual between 0 and 100");
            t.HasCheckConstraint("ck_taxas_de_cartao_parcelas", "parcelas between 1 and 24");
        });
        builder.Property(t => t.Bandeira).HasConversion<string>().HasMaxLength(20);
        builder.Property(t => t.TaxaPercentual).HasPrecision(5, 2);
        builder.HasIndex(t => new { t.MeioDePagamentoId, t.Bandeira, t.Parcelas }).IsUnique();
    }
}

internal sealed class ContaRecorrenteConfiguration : CadastroComNomeConfiguration<ContaRecorrente>
{
    public ContaRecorrenteConfiguration() : base("contas_recorrentes")
    {
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<ContaRecorrente> builder)
    {
        builder.ToTable("contas_recorrentes", t =>
        {
            t.HasCheckConstraint("ck_contas_recorrentes_valor", "valor > 0");
            t.HasCheckConstraint("ck_contas_recorrentes_dia", "dia_do_vencimento between 1 and 31");
        });
        builder.Property(c => c.Valor).HasPrecision(14, 2);
        builder.Property(c => c.Observacao).HasMaxLength(1000);
        builder.HasOne(c => c.Fornecedor).WithMany().HasForeignKey(c => c.FornecedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.CategoriaFinanceira).WithMany().HasForeignKey(c => c.CategoriaFinanceiraId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class OperadoraConfiguration() : CadastroComNomeConfiguration<Operadora>("operadoras");

internal sealed class SubstituicaoConfiguration : IEntityTypeConfiguration<Substituicao>
{
    public void Configure(EntityTypeBuilder<Substituicao> builder)
    {
        builder.ToTable("substituicoes", t =>
        {
            t.HasCheckConstraint("ck_substituicoes_valores", "valor_substituido > 0 AND valor_novo > 0");
        });
        builder.Property(s => s.ValorSubstituido).HasPrecision(14, 2);
        builder.Property(s => s.ValorNovo).HasPrecision(14, 2);
        builder.Property(s => s.Observacao).HasMaxLength(500);
        builder.Ignore(s => s.Diferenca);
    }
}
