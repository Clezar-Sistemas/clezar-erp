using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class TrocoPagadorESobMedida : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.AddColumn<decimal>(
                name: "troco",
                table: "vendas",
                type: "numeric(14,2)",
                precision: 14,
                scale: 2,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AlterColumn<Guid>(
                name: "sku_id",
                table: "itens_de_venda",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<string>(
                name: "descricao",
                table: "itens_de_venda",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "tamanho_livre",
                table: "itens_de_venda",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "sku_id",
                table: "itens_de_encomenda",
                type: "uuid",
                nullable: true,
                oldClrType: typeof(Guid),
                oldType: "uuid");

            migrationBuilder.AddColumn<string>(
                name: "descricao",
                table: "itens_de_encomenda",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "observacao",
                table: "itens_de_encomenda",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "tamanho_livre",
                table: "itens_de_encomenda",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_itens_de_venda_sob_medida",
                table: "itens_de_venda",
                sql: "sku_id IS NOT NULL OR (origem = 'Encomenda' AND descricao IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_itens_de_encomenda_sob_medida",
                table: "itens_de_encomenda",
                sql: "sku_id IS NOT NULL OR (descricao IS NOT NULL AND NOT do_estoque)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "num_nonnulls(cliente_id, revendedor_id) <= 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_itens_de_venda_sob_medida",
                table: "itens_de_venda");

            migrationBuilder.DropCheckConstraint(
                name: "ck_itens_de_encomenda_sob_medida",
                table: "itens_de_encomenda");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.DropColumn(
                name: "troco",
                table: "vendas");

            migrationBuilder.DropColumn(
                name: "descricao",
                table: "itens_de_venda");

            migrationBuilder.DropColumn(
                name: "tamanho_livre",
                table: "itens_de_venda");

            migrationBuilder.DropColumn(
                name: "descricao",
                table: "itens_de_encomenda");

            migrationBuilder.DropColumn(
                name: "observacao",
                table: "itens_de_encomenda");

            migrationBuilder.DropColumn(
                name: "tamanho_livre",
                table: "itens_de_encomenda");

            migrationBuilder.AlterColumn<Guid>(
                name: "sku_id",
                table: "itens_de_venda",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AlterColumn<Guid>(
                name: "sku_id",
                table: "itens_de_encomenda",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"),
                oldClrType: typeof(Guid),
                oldType: "uuid",
                oldNullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "num_nonnulls(cliente_id, revendedor_id, operadora_id) <= 1");
        }
    }
}
