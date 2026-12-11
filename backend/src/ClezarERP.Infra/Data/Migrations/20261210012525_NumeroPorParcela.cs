using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class NumeroPorParcela : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_contas_a_receber_empresa_id_numero",
                table: "contas_a_receber");

            migrationBuilder.DropIndex(
                name: "ix_contas_a_pagar_empresa_id_numero",
                table: "contas_a_pagar");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_empresa_id_numero_parcela",
                table: "contas_a_receber",
                columns: new[] { "empresa_id", "numero", "parcela" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_empresa_id_numero_parcela",
                table: "contas_a_pagar",
                columns: new[] { "empresa_id", "numero", "parcela" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_contas_a_receber_empresa_id_numero_parcela",
                table: "contas_a_receber");

            migrationBuilder.DropIndex(
                name: "ix_contas_a_pagar_empresa_id_numero_parcela",
                table: "contas_a_pagar");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_empresa_id_numero",
                table: "contas_a_receber",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_empresa_id_numero",
                table: "contas_a_pagar",
                columns: new[] { "empresa_id", "numero" },
                unique: true);
        }
    }
}
