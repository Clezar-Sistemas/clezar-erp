using ClezarERP.Domain.Entities.Whatsapp;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ClezarERP.Infra.Data.Configurations;

internal sealed class NumeroDeWhatsappConfiguration : IEntityTypeConfiguration<NumeroDeWhatsapp>
{
    public void Configure(EntityTypeBuilder<NumeroDeWhatsapp> builder)
    {
        builder.ToTable("numeros_de_whatsapp", t => t.HasCheckConstraint("ck_numeros_de_whatsapp_status", "status IN ('Desconectado', 'AguardandoQr', 'Conectado')"));

        builder.Property(n => n.Apelido).HasMaxLength(60);
        builder.Property(n => n.Telefone).HasMaxLength(20);
        builder.Property(n => n.Status).HasConversion<string>().HasMaxLength(20);

        builder.HasIndex(n => new { n.EmpresaId, n.Apelido }).IsUnique();
    }
}

internal sealed class ConversaDeWhatsappConfiguration : IEntityTypeConfiguration<ConversaDeWhatsapp>
{
    public void Configure(EntityTypeBuilder<ConversaDeWhatsapp> builder)
    {
        builder.ToTable("conversas_de_whatsapp", t => t.HasCheckConstraint("ck_conversas_de_whatsapp_nao_lidas", "nao_lidas >= 0"));

        builder.Property(c => c.Telefone).HasMaxLength(20);
        builder.Property(c => c.Nome).HasMaxLength(ConversaDeWhatsapp.TamanhoMaximoDoNome);
        builder.Property(c => c.FotoDoPerfilChave).HasMaxLength(120);
        builder.Property(c => c.Previa).HasMaxLength(ConversaDeWhatsapp.TamanhoMaximoDaPrevia);

        builder.HasOne(c => c.Numero).WithMany().HasForeignKey(c => c.NumeroId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(c => c.Cliente).WithMany().HasForeignKey(c => c.ClienteId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(c => c.Revendedor).WithMany().HasForeignKey(c => c.RevendedorId).OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(c => new { c.NumeroId, c.Telefone }).IsUnique();
        builder.HasIndex(c => new { c.EmpresaId, c.UltimaMensagemEm });
    }
}

internal sealed class MensagemDaConversaConfiguration : IEntityTypeConfiguration<MensagemDaConversa>
{
    public void Configure(EntityTypeBuilder<MensagemDaConversa> builder)
    {
        builder.ToTable("mensagens_das_conversas", t =>
        {
            t.HasCheckConstraint("ck_mensagens_das_conversas_direcao", "direcao IN ('Recebida', 'Enviada')");
            t.HasCheckConstraint("ck_mensagens_das_conversas_tipo", "tipo IN ('Texto', 'Foto', 'Outro')");
        });

        builder.Property(m => m.IdNoWhatsapp).HasMaxLength(MensagemDaConversa.TamanhoMaximoDoId);
        builder.Property(m => m.Texto).HasMaxLength(MensagemDaConversa.TamanhoMaximoDoTexto);
        builder.Property(m => m.FotoChave).HasMaxLength(120);
        builder.Property(m => m.Direcao).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Tipo).HasConversion<string>().HasMaxLength(20);

        builder.HasOne(m => m.Conversa).WithMany().HasForeignKey(m => m.ConversaId).OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(m => new { m.NumeroId, m.IdNoWhatsapp }).IsUnique();
        builder.HasIndex(m => new { m.ConversaId, m.Em });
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
