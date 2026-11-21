using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class PlataformaIntegracoesJobsEBancosEmJson : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_contas_bancarias_bancos_banco_id",
                table: "contas_bancarias");

            migrationBuilder.DropTable(
                name: "bancos");

            migrationBuilder.DropIndex(
                name: "ix_contas_bancarias_banco_id",
                table: "contas_bancarias");

            migrationBuilder.AddColumn<string>(
                name: "banco_nome",
                table: "contas_bancarias",
                type: "character varying(150)",
                maxLength: 150,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "execucoes_de_job",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    chave = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    iniciado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    concluido_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    sucesso = table.Column<bool>(type: "boolean", nullable: false),
                    mensagem = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    disparado_por = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_execucoes_de_job", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "integracoes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    chave = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    ativa = table.Column<bool>(type: "boolean", nullable: false),
                    valores_json = table.Column<string>(type: "text", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_integracoes", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_execucoes_de_job_chave_iniciado_em",
                table: "execucoes_de_job",
                columns: new[] { "chave", "iniciado_em" });

            migrationBuilder.CreateIndex(
                name: "ix_integracoes_chave",
                table: "integracoes",
                column: "chave",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "execucoes_de_job");

            migrationBuilder.DropTable(
                name: "integracoes");

            migrationBuilder.DropColumn(
                name: "banco_nome",
                table: "contas_bancarias");

            migrationBuilder.CreateTable(
                name: "bancos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    codigo = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ispb = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    nome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_bancos", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_contas_bancarias_banco_id",
                table: "contas_bancarias",
                column: "banco_id");

            migrationBuilder.CreateIndex(
                name: "ix_bancos_codigo",
                table: "bancos",
                column: "codigo",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "fk_contas_bancarias_bancos_banco_id",
                table: "contas_bancarias",
                column: "banco_id",
                principalTable: "bancos",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }
    }
}
