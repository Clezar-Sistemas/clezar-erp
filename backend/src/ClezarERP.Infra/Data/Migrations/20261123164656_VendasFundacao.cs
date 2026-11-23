using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class VendasFundacao : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_saldos_estoque_quantidade",
                table: "saldos_estoque");

            migrationBuilder.DropCheckConstraint(
                name: "ck_movimentacoes_estoque_saldo_apos",
                table: "movimentacoes_estoque");

            migrationBuilder.AddColumn<Guid>(
                name: "origem_id",
                table: "movimentacoes_estoque",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "origem_tipo",
                table: "movimentacoes_estoque",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "automatica",
                table: "baixas_de_receber",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "automatica",
                table: "baixas_de_pagar",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "configuracoes_de_vendas",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    permitir_venda_sem_estoque = table.Column<bool>(type: "boolean", nullable: false),
                    avisar_venda_sem_estoque = table.Column<bool>(type: "boolean", nullable: false),
                    destacar_tamanhos_sem_estoque = table.Column<bool>(type: "boolean", nullable: false),
                    dias_de_alerta_de_encomenda = table.Column<int>(type: "integer", nullable: false),
                    mensagem_de_encomenda_parcial = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    mensagem_de_encomenda_concluida = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_configuracoes_de_vendas", x => x.id);
                    table.CheckConstraint("ck_configuracoes_de_vendas_dias", "dias_de_alerta_de_encomenda between 0 and 60");
                });

            migrationBuilder.CreateIndex(
                name: "ix_movimentacoes_estoque_origem_tipo_origem_id",
                table: "movimentacoes_estoque",
                columns: new[] { "origem_tipo", "origem_id" });

            migrationBuilder.CreateIndex(
                name: "ix_configuracoes_de_vendas_empresa_id",
                table: "configuracoes_de_vendas",
                column: "empresa_id",
                unique: true);

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("configuracoes_de_vendas"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "configuracoes_de_vendas");

            migrationBuilder.DropIndex(
                name: "ix_movimentacoes_estoque_origem_tipo_origem_id",
                table: "movimentacoes_estoque");

            migrationBuilder.DropColumn(
                name: "origem_id",
                table: "movimentacoes_estoque");

            migrationBuilder.DropColumn(
                name: "origem_tipo",
                table: "movimentacoes_estoque");

            migrationBuilder.DropColumn(
                name: "automatica",
                table: "baixas_de_receber");

            migrationBuilder.DropColumn(
                name: "automatica",
                table: "baixas_de_pagar");

            migrationBuilder.AddCheckConstraint(
                name: "ck_saldos_estoque_quantidade",
                table: "saldos_estoque",
                sql: "quantidade >= 0");

            migrationBuilder.AddCheckConstraint(
                name: "ck_movimentacoes_estoque_saldo_apos",
                table: "movimentacoes_estoque",
                sql: "saldo_apos >= 0");
        }
    }
}
