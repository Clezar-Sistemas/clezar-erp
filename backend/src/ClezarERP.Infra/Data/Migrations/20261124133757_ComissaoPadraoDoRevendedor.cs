using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class ComissaoPadraoDoRevendedor : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "comissao_padrao",
                table: "revendedores",
                type: "numeric(5,2)",
                precision: 5,
                scale: 2,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_revendedores_comissao_padrao",
                table: "revendedores",
                sql: "comissao_padrao IS NULL OR comissao_padrao between 0 and 100");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_revendedores_comissao_padrao",
                table: "revendedores");

            migrationBuilder.DropColumn(
                name: "comissao_padrao",
                table: "revendedores");
        }
    }
}
