using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CatalogoSelosEContatos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "endereco",
                table: "empresas",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "instagram",
                table: "empresas",
                type: "character varying(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "whatsapp",
                table: "empresas",
                type: "character varying(13)",
                maxLength: 13,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "selos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    imagem_chave = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_selos", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "produto_selos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    produto_id = table.Column<Guid>(type: "uuid", nullable: false),
                    selo_id = table.Column<Guid>(type: "uuid", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_produto_selos", x => x.id);
                    table.ForeignKey(
                        name: "fk_produto_selos_produtos_produto_id",
                        column: x => x.produto_id,
                        principalTable: "produtos",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_produto_selos_selos_selo_id",
                        column: x => x.selo_id,
                        principalTable: "selos",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_produto_selos_produto_id_selo_id",
                table: "produto_selos",
                columns: new[] { "produto_id", "selo_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_produto_selos_selo_id",
                table: "produto_selos",
                column: "selo_id");

            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_selos_empresa_id_nome ON selos (empresa_id, lower(nome));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("selos"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("produto_selos"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "produto_selos");

            migrationBuilder.DropTable(
                name: "selos");

            migrationBuilder.DropColumn(
                name: "endereco",
                table: "empresas");

            migrationBuilder.DropColumn(
                name: "instagram",
                table: "empresas");

            migrationBuilder.DropColumn(
                name: "whatsapp",
                table: "empresas");
        }
    }
}
