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
            t.HasCheckConstraint($"ck_{tabela}_status", "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado', 'Substituido')");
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
        // Quem deve é um só: cliente, revendedor ou operadora. Sem nenhum só o que nasce de um documento (a venda de consumidor final).
        tabela.HasCheckConstraint("ck_contas_a_receber_pessoa", "num_nonnulls(cliente_id, revendedor_id) <= 1");
        // O título trocado aponta para a substituição que o trocou, e só ele.
        tabela.HasCheckConstraint("ck_contas_a_receber_substituicao", "(status = 'Substituido') = (substituicao_id IS NOT NULL) OR status = 'Cancelado'");
        tabela.HasCheckConstraint("ck_contas_a_receber_taxa", "taxa_percentual IS NULL OR taxa_percentual BETWEEN 0 AND 100");
    }

    protected override void ConfigurarCampos(EntityTypeBuilder<ContaReceber> builder)
    {
        // Preenchidos pelo trigger: o EF nunca envia, só lê de volta.
        builder.Property(t => t.PagadorId).ValueGeneratedOnAddOrUpdate();
        builder.Property(t => t.PagadorNome).HasDefaultValue("").ValueGeneratedOnAddOrUpdate();

        builder.Property(c => c.Bandeira).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.TaxaPercentual).HasPrecision(5, 2);
        builder.Property(c => c.ValorLiquidoPrevisto).HasPrecision(14, 2);
        builder.Property(c => c.TaxaRepassadaAoCliente).HasDefaultValue(false);
        builder.HasOne(c => c.Cliente).WithMany().HasForeignKey(c => c.ClienteId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Revendedor).WithMany().HasForeignKey(c => c.RevendedorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Operadora).WithMany().HasForeignKey(c => c.OperadoraId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Substituicao).WithMany().HasForeignKey(c => c.SubstituicaoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.SubstituicaoDeOrigem).WithMany().HasForeignKey(c => c.SubstituicaoDeOrigemId).OnDelete(DeleteBehavior.Restrict);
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
        builder.Ignore(b => b.Estornada);
        builder.Property(b => b.MotivoDoEstorno).HasMaxLength(300);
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

    protected override void ConfigurarCampos(EntityTypeBuilder<BaixaDeReceber> builder)
    {
        builder.Property(b => b.Taxa).HasPrecision(14, 2);
        builder.Property(b => b.Troco).HasPrecision(14, 2);
    }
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

internal sealed class ExtratoImportadoConfiguration : IEntityTypeConfiguration<ExtratoImportado>
{
    public void Configure(EntityTypeBuilder<ExtratoImportado> builder)
    {
        builder.ToTable("extratos_importados");
        builder.Property(e => e.NomeDoArquivo).HasMaxLength(200).IsRequired();
        builder.HasOne(e => e.ContaBancaria).WithMany().HasForeignKey(e => e.ContaBancariaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(e => new { e.EmpresaId, e.ContaBancariaId, e.CriadoEm });
    }
}

internal sealed class TransacaoBancariaConfiguration : IEntityTypeConfiguration<TransacaoBancaria>
{
    public void Configure(EntityTypeBuilder<TransacaoBancaria> builder)
    {
        builder.ToTable("transacoes_bancarias", t => t.HasCheckConstraint("ck_transacoes_bancarias_valor", "valor <> 0"));
        builder.Property(t => t.Fitid).HasMaxLength(100).IsRequired();
        builder.Property(t => t.Valor).HasPrecision(14, 2);
        builder.Property(t => t.Descricao).HasMaxLength(200).IsRequired();
        builder.Property(t => t.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(t => t.Motivo).HasMaxLength(300);
        builder.HasOne(t => t.ExtratoImportado).WithMany().HasForeignKey(t => t.ExtratoImportadoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(t => t.ContaBancaria).WithMany().HasForeignKey(t => t.ContaBancariaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(t => t.Baixas).WithOne(b => b.TransacaoBancaria).HasForeignKey(b => b.TransacaoBancariaId).OnDelete(DeleteBehavior.Restrict);

        // Importar o mesmo arquivo duas vezes não duplica: o banco garante, por empresa, um lançamento por conta + FITID.
        builder.HasIndex(t => new { t.EmpresaId, t.ContaBancariaId, t.Fitid }).IsUnique();
        builder.HasIndex(t => new { t.EmpresaId, t.ContaBancariaId, t.Status, t.Data });
    }
}

internal sealed class ConciliacaoDeBaixaConfiguration : IEntityTypeConfiguration<ConciliacaoDeBaixa>
{
    public void Configure(EntityTypeBuilder<ConciliacaoDeBaixa> builder)
    {
        builder.ToTable("conciliacoes_de_baixa");
        builder.Property(c => c.BaixaTipo).HasMaxLength(40).IsRequired();
        // Uma baixa só nasce de uma conciliação.
        builder.HasIndex(c => new { c.EmpresaId, c.BaixaTipo, c.BaixaId }).IsUnique();
    }
}
