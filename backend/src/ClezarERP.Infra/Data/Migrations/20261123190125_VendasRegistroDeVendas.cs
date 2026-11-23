using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class VendasRegistroDeVendas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.CreateTable(
                name: "vendas",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    cliente_id = table.Column<Guid>(type: "uuid", nullable: true),
                    revendedor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    origem = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    tipo_de_preco = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    desconto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    total = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    observacao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    cancelada_em = table.Column<DateOnly>(type: "date", nullable: true),
                    motivo_do_cancelamento = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_vendas", x => x.id);
                    table.CheckConstraint("ck_vendas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
                    table.CheckConstraint("ck_vendas_pessoa", "NOT (cliente_id IS NOT NULL AND revendedor_id IS NOT NULL)");
                    table.CheckConstraint("ck_vendas_status", "status IN ('Gerada', 'Cancelada')");
                    table.CheckConstraint("ck_vendas_valores", "desconto >= 0 AND total > 0");
                    table.ForeignKey(
                        name: "fk_vendas_clientes_cliente_id",
                        column: x => x.cliente_id,
                        principalTable: "clientes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_vendas_revendedores_revendedor_id",
                        column: x => x.revendedor_id,
                        principalTable: "revendedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_venda",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    venda_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ordem = table.Column<int>(type: "integer", nullable: false),
                    sku_id = table.Column<Guid>(type: "uuid", nullable: false),
                    quantidade = table.Column<int>(type: "integer", nullable: false),
                    preco_unitario = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    desconto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    total = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    origem = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    origem_item_id = table.Column<Guid>(type: "uuid", nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_venda", x => x.id);
                    table.CheckConstraint("ck_itens_de_venda_ordem", "ordem >= 1");
                    table.CheckConstraint("ck_itens_de_venda_valores", "quantidade > 0 AND preco_unitario >= 0 AND desconto >= 0 AND total >= 0");
                    table.ForeignKey(
                        name: "fk_itens_de_venda_skus_sku_id",
                        column: x => x.sku_id,
                        principalTable: "skus",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_itens_de_venda_vendas_venda_id",
                        column: x => x.venda_id,
                        principalTable: "vendas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "NOT (cliente_id IS NOT NULL AND revendedor_id IS NOT NULL)");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_venda_sku_id",
                table: "itens_de_venda",
                column: "sku_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_venda_venda_id_ordem",
                table: "itens_de_venda",
                columns: new[] { "venda_id", "ordem" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_vendas_cliente_id",
                table: "vendas",
                column: "cliente_id");

            migrationBuilder.CreateIndex(
                name: "ix_vendas_empresa_id_cliente_id",
                table: "vendas",
                columns: new[] { "empresa_id", "cliente_id" });

            migrationBuilder.CreateIndex(
                name: "ix_vendas_empresa_id_data",
                table: "vendas",
                columns: new[] { "empresa_id", "data" });

            migrationBuilder.CreateIndex(
                name: "ix_vendas_empresa_id_numero",
                table: "vendas",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_vendas_revendedor_id",
                table: "vendas",
                column: "revendedor_id");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("vendas"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_venda"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "itens_de_venda");

            migrationBuilder.DropTable(
                name: "vendas");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "(cliente_id IS NULL) <> (revendedor_id IS NULL)");
        }
    }
}
