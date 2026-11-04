using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CatalogoComposicoes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "composicao",
                table: "produtos");

            migrationBuilder.AddColumn<Guid>(
                name: "composicao_id",
                table: "produtos",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "composicoes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_composicoes", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_produtos_composicao_id",
                table: "produtos",
                column: "composicao_id");

            migrationBuilder.AddForeignKey(
                name: "fk_produtos_composicoes_composicao_id",
                table: "produtos",
                column: "composicao_id",
                principalTable: "composicoes",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            // Nome único por empresa, sem diferenciar maiúsculas de minúsculas (o EF não modela índice sobre expressão).
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_composicoes_empresa_id_nome ON composicoes (empresa_id, lower(nome));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("composicoes"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_produtos_composicoes_composicao_id",
                table: "produtos");

            migrationBuilder.DropTable(
                name: "composicoes");

            migrationBuilder.DropIndex(
                name: "ix_produtos_composicao_id",
                table: "produtos");

            migrationBuilder.DropColumn(
                name: "composicao_id",
                table: "produtos");

            migrationBuilder.AddColumn<string>(
                name: "composicao",
                table: "produtos",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }
    }
}
