using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class ClienteLocalizacao : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "latitude",
                table: "clientes",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<double>(
                name: "longitude",
                table: "clientes",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_clientes_localizacao",
                table: "clientes",
                sql: "(latitude IS NULL AND longitude IS NULL) OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_clientes_localizacao",
                table: "clientes");

            migrationBuilder.DropColumn(
                name: "latitude",
                table: "clientes");

            migrationBuilder.DropColumn(
                name: "longitude",
                table: "clientes");
        }
    }
}
