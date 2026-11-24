using System;
using ClezarERP.Infra.Tenancy;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class WhatsappNumerosEFila : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "numeros_de_whatsapp",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    apelido = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    telefone = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    limite_diario = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_numeros_de_whatsapp", x => x.id);
                    table.CheckConstraint("ck_numeros_de_whatsapp_limite", "limite_diario between 1 and 1000");
                    table.CheckConstraint("ck_numeros_de_whatsapp_status", "status IN ('Desconectado', 'AguardandoQr', 'Conectado')");
                });

            migrationBuilder.CreateTable(
                name: "mensagens_de_whatsapp",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero_id = table.Column<Guid>(type: "uuid", nullable: false),
                    destino = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    texto = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    fotos = table.Column<List<string>>(type: "text[]", nullable: false),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    tentativas = table.Column<int>(type: "integer", nullable: false),
                    enviar_apos = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    enviada_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    erro = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_mensagens_de_whatsapp", x => x.id);
                    table.CheckConstraint("ck_mensagens_de_whatsapp_conteudo", "texto <> '' OR cardinality(fotos) > 0");
                    table.CheckConstraint("ck_mensagens_de_whatsapp_envio", "(status = 'Enviada') = (enviada_em IS NOT NULL)");
                    table.CheckConstraint("ck_mensagens_de_whatsapp_fotos", "cardinality(fotos) <= 10");
                    table.CheckConstraint("ck_mensagens_de_whatsapp_status", "status IN ('Pendente', 'Enviando', 'Enviada', 'Falhou')");
                    table.CheckConstraint("ck_mensagens_de_whatsapp_tentativas", "tentativas >= 0");
                    table.ForeignKey(
                        name: "fk_mensagens_de_whatsapp_numeros_de_whatsapp_numero_id",
                        column: x => x.numero_id,
                        principalTable: "numeros_de_whatsapp",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_mensagens_de_whatsapp_empresa_id_criado_em",
                table: "mensagens_de_whatsapp",
                columns: new[] { "empresa_id", "criado_em" });

            migrationBuilder.CreateIndex(
                name: "ix_mensagens_de_whatsapp_numero_id_status_enviar_apos",
                table: "mensagens_de_whatsapp",
                columns: new[] { "numero_id", "status", "enviar_apos" });

            migrationBuilder.CreateIndex(
                name: "ix_numeros_de_whatsapp_empresa_id_apelido",
                table: "numeros_de_whatsapp",
                columns: new[] { "empresa_id", "apelido" },
                unique: true);

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("numeros_de_whatsapp"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("mensagens_de_whatsapp"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "mensagens_de_whatsapp");

            migrationBuilder.DropTable(
                name: "numeros_de_whatsapp");
        }
    }
}
