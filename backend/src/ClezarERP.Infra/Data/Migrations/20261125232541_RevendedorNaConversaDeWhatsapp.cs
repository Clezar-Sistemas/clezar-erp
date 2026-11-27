using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class RevendedorNaConversaDeWhatsapp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "revendedor_id",
                table: "conversas_de_whatsapp",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_conversas_de_whatsapp_revendedor_id",
                table: "conversas_de_whatsapp",
                column: "revendedor_id");

            migrationBuilder.AddForeignKey(
                name: "fk_conversas_de_whatsapp_revendedores_revendedor_id",
                table: "conversas_de_whatsapp",
                column: "revendedor_id",
                principalTable: "revendedores",
                principalColumn: "id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_conversas_de_whatsapp_revendedores_revendedor_id",
                table: "conversas_de_whatsapp");

            migrationBuilder.DropIndex(
                name: "ix_conversas_de_whatsapp_revendedor_id",
                table: "conversas_de_whatsapp");

            migrationBuilder.DropColumn(
                name: "revendedor_id",
                table: "conversas_de_whatsapp");
        }
    }
}
