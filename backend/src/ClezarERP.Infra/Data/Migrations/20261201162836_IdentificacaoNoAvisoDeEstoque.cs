using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class IdentificacaoNoAvisoDeEstoque : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "identificacao_no_aviso",
                table: "configuracoes_de_vendas",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Referencia");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "identificacao_no_aviso",
                table: "configuracoes_de_vendas");
        }
    }
}
