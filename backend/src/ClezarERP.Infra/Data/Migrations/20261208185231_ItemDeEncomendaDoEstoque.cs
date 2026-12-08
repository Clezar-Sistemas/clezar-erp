using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class ItemDeEncomendaDoEstoque : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "do_estoque",
                table: "itens_de_encomenda",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddCheckConstraint(
                name: "ck_itens_de_encomenda_do_estoque",
                table: "itens_de_encomenda",
                sql: "NOT do_estoque OR fabricada = solicitada");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_itens_de_encomenda_do_estoque",
                table: "itens_de_encomenda");

            migrationBuilder.DropColumn(
                name: "do_estoque",
                table: "itens_de_encomenda");
        }
    }
}
