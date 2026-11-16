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
