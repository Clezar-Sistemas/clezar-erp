using ClezarERP.Domain.Entities.Whatsapp;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class NumeroDeWhatsappConfiguration : IEntityTypeConfiguration<NumeroDeWhatsapp>
{
    public void Configure(EntityTypeBuilder<NumeroDeWhatsapp> builder)
    {
        builder.ToTable("numeros_de_whatsapp", t =>
        {
            t.HasCheckConstraint("ck_numeros_de_whatsapp_status", "status IN ('Desconectado', 'AguardandoQr', 'Conectado')");
            t.HasCheckConstraint("ck_numeros_de_whatsapp_limite", "limite_diario between 1 and 1000");
        });

        builder.Property(n => n.Apelido).HasMaxLength(60);
        builder.Property(n => n.Telefone).HasMaxLength(20);
        builder.Property(n => n.Status).HasConversion<string>().HasMaxLength(20);

        builder.HasIndex(n => new { n.EmpresaId, n.Apelido }).IsUnique();
    }
}

internal sealed class MensagemDeWhatsappConfiguration : IEntityTypeConfiguration<MensagemDeWhatsapp>
{
    public void Configure(EntityTypeBuilder<MensagemDeWhatsapp> builder)
    {
        builder.ToTable("mensagens_de_whatsapp", t =>
        {
            t.HasCheckConstraint("ck_mensagens_de_whatsapp_status", "status IN ('Pendente', 'Enviando', 'Enviada', 'Falhou')");
            t.HasCheckConstraint("ck_mensagens_de_whatsapp_tentativas", "tentativas >= 0");
            t.HasCheckConstraint("ck_mensagens_de_whatsapp_envio", "(status = 'Enviada') = (enviada_em IS NOT NULL)");
            t.HasCheckConstraint("ck_mensagens_de_whatsapp_fotos", "cardinality(fotos) <= 10");
            // Sem texto, só com foto.
            t.HasCheckConstraint("ck_mensagens_de_whatsapp_conteudo", "texto <> '' OR cardinality(fotos) > 0");
        });

        builder.Property(m => m.Destino).HasMaxLength(20);
        builder.Property(m => m.Texto).HasMaxLength(MensagemDeWhatsapp.TamanhoMaximoDoTexto);
        builder.Property(m => m.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Erro).HasMaxLength(300);

        builder.HasOne(m => m.Numero).WithMany().HasForeignKey(m => m.NumeroId).OnDelete(DeleteBehavior.Restrict);

        // A busca da fila: as pendentes de um número, na ordem em que podem sair.
        builder.HasIndex(m => new { m.NumeroId, m.Status, m.EnviarApos });
        builder.HasIndex(m => new { m.EmpresaId, m.CriadoEm });
    }
}
