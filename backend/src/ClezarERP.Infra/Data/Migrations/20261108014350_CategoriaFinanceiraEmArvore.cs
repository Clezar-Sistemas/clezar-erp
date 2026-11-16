using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CategoriaFinanceiraEmArvore : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "parent_id",
                table: "categorias_financeiras",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_categorias_financeiras_parent_id",
                table: "categorias_financeiras",
                column: "parent_id");

            migrationBuilder.AddCheckConstraint(
                name: "ck_categorias_financeiras_pai_diferente",
                table: "categorias_financeiras",
                sql: "parent_id IS NULL OR parent_id <> id");

            migrationBuilder.AddForeignKey(
                name: "fk_categorias_financeiras_categorias_financeiras_parent_id",
                table: "categorias_financeiras",
                column: "parent_id",
                principalTable: "categorias_financeiras",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            // O nome deixa de ser único na empresa toda e passa a ser único entre irmãs (mesma empresa e mesma categoria de cima),
            // como nas categorias de produto. O EF não modela índice sobre expressão.
            migrationBuilder.Sql("DROP INDEX ix_categorias_financeiras_empresa_id_nome;");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_categorias_financeiras_empresa_id_parent_id_nome ON categorias_financeiras (empresa_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(nome));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP INDEX ix_categorias_financeiras_empresa_id_parent_id_nome;");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_categorias_financeiras_empresa_id_nome ON categorias_financeiras (empresa_id, lower(nome));");

            migrationBuilder.DropForeignKey(
                name: "fk_categorias_financeiras_categorias_financeiras_parent_id",
                table: "categorias_financeiras");

            migrationBuilder.DropIndex(
                name: "ix_categorias_financeiras_parent_id",
                table: "categorias_financeiras");

            migrationBuilder.DropCheckConstraint(
                name: "ck_categorias_financeiras_pai_diferente",
                table: "categorias_financeiras");

            migrationBuilder.DropColumn(
                name: "parent_id",
                table: "categorias_financeiras");
        }
    }
}
