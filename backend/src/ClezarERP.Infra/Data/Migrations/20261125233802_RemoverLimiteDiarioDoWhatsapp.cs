using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class RemoverLimiteDiarioDoWhatsapp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_numeros_de_whatsapp_limite",
                table: "numeros_de_whatsapp");

            migrationBuilder.DropColumn(
                name: "limite_diario",
                table: "numeros_de_whatsapp");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "limite_diario",
                table: "numeros_de_whatsapp",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddCheckConstraint(
                name: "ck_numeros_de_whatsapp_limite",
                table: "numeros_de_whatsapp",
                sql: "limite_diario between 1 and 1000");
        }
    }
}
