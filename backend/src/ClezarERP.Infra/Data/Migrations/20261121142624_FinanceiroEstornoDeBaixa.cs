using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FinanceiroEstornoDeBaixa : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "estornada_em",
                table: "baixas_de_receber",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "motivo_do_estorno",
                table: "baixas_de_receber",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "estornada_em",
                table: "baixas_de_pagar",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "motivo_do_estorno",
                table: "baixas_de_pagar",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "estornada_em",
                table: "baixas_de_receber");

            migrationBuilder.DropColumn(
                name: "motivo_do_estorno",
                table: "baixas_de_receber");

            migrationBuilder.DropColumn(
                name: "estornada_em",
                table: "baixas_de_pagar");

            migrationBuilder.DropColumn(
                name: "motivo_do_estorno",
                table: "baixas_de_pagar");
        }
    }
}
