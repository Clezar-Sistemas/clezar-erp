using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class WhatsappConversas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "conversas_de_whatsapp",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero_id = table.Column<Guid>(type: "uuid", nullable: false),
                    telefone = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    nome = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    cliente_id = table.Column<Guid>(type: "uuid", nullable: true),
                    previa = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    ultima_mensagem_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    nao_lidas = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conversas_de_whatsapp", x => x.id);
                    table.CheckConstraint("ck_conversas_de_whatsapp_nao_lidas", "nao_lidas >= 0");
                    table.ForeignKey(
                        name: "fk_conversas_de_whatsapp_clientes_cliente_id",
                        column: x => x.cliente_id,
                        principalTable: "clientes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "fk_conversas_de_whatsapp_numeros_de_whatsapp_numero_id",
                        column: x => x.numero_id,
                        principalTable: "numeros_de_whatsapp",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "mensagens_das_conversas",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conversa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero_id = table.Column<Guid>(type: "uuid", nullable: false),
                    id_no_whatsapp = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    direcao = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    texto = table.Column<string>(type: "character varying(8000)", maxLength: 8000, nullable: false),
                    foto_chave = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_mensagens_das_conversas", x => x.id);
                    table.CheckConstraint("ck_mensagens_das_conversas_direcao", "direcao IN ('Recebida', 'Enviada')");
                    table.CheckConstraint("ck_mensagens_das_conversas_tipo", "tipo IN ('Texto', 'Foto', 'Outro')");
                    table.ForeignKey(
                        name: "fk_mensagens_das_conversas_conversas_de_whatsapp_conversa_id",
                        column: x => x.conversa_id,
                        principalTable: "conversas_de_whatsapp",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_conversas_de_whatsapp_cliente_id",
                table: "conversas_de_whatsapp",
                column: "cliente_id");

            migrationBuilder.CreateIndex(
                name: "ix_conversas_de_whatsapp_empresa_id_ultima_mensagem_em",
                table: "conversas_de_whatsapp",
                columns: new[] { "empresa_id", "ultima_mensagem_em" });

            migrationBuilder.CreateIndex(
                name: "ix_conversas_de_whatsapp_numero_id_telefone",
                table: "conversas_de_whatsapp",
                columns: new[] { "numero_id", "telefone" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_mensagens_das_conversas_conversa_id_em",
                table: "mensagens_das_conversas",
                columns: new[] { "conversa_id", "em" });

            migrationBuilder.CreateIndex(
                name: "ix_mensagens_das_conversas_numero_id_id_no_whatsapp",
                table: "mensagens_das_conversas",
                columns: new[] { "numero_id", "id_no_whatsapp" },
                unique: true);

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("conversas_de_whatsapp"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("mensagens_das_conversas"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "mensagens_das_conversas");

            migrationBuilder.DropTable(
                name: "conversas_de_whatsapp");
        }
    }
}
