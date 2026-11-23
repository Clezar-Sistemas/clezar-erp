using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class EncomendasRegistroDeEncomendas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "encomendas",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    cliente_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data_do_pedido = table.Column<DateOnly>(type: "date", nullable: false),
                    previsao_de_entrega = table.Column<DateOnly>(type: "date", nullable: false),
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
                    table.PrimaryKey("pk_encomendas", x => x.id);
                    table.CheckConstraint("ck_encomendas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
                    table.CheckConstraint("ck_encomendas_status", "status IN ('Aberta', 'EmProducao', 'Pronta', 'Entregue', 'Cancelada')");
                    table.ForeignKey(
                        name: "fk_encomendas_clientes_cliente_id",
                        column: x => x.cliente_id,
                        principalTable: "clientes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_encomenda",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    encomenda_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ordem = table.Column<int>(type: "integer", nullable: false),
                    sku_id = table.Column<Guid>(type: "uuid", nullable: false),
                    solicitada = table.Column<int>(type: "integer", nullable: false),
                    fabricada = table.Column<int>(type: "integer", nullable: false),
                    entregue = table.Column<int>(type: "integer", nullable: false),
                    preco_unitario = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_encomenda", x => x.id);
                    table.CheckConstraint("ck_itens_de_encomenda_ordem", "ordem >= 1");
                    table.CheckConstraint("ck_itens_de_encomenda_preco", "preco_unitario >= 0");
                    table.CheckConstraint("ck_itens_de_encomenda_quantidades", "solicitada > 0 AND fabricada >= 0 AND entregue >= 0 AND entregue <= fabricada AND fabricada <= solicitada");
                    table.ForeignKey(
                        name: "fk_itens_de_encomenda_encomendas_encomenda_id",
                        column: x => x.encomenda_id,
                        principalTable: "encomendas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_itens_de_encomenda_skus_sku_id",
                        column: x => x.sku_id,
                        principalTable: "skus",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_encomendas_cliente_id",
                table: "encomendas",
                column: "cliente_id");

            migrationBuilder.CreateIndex(
                name: "ix_encomendas_empresa_id_cliente_id",
                table: "encomendas",
                columns: new[] { "empresa_id", "cliente_id" });

            migrationBuilder.CreateIndex(
                name: "ix_encomendas_empresa_id_numero",
                table: "encomendas",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_encomendas_empresa_id_status_previsao_de_entrega",
                table: "encomendas",
                columns: new[] { "empresa_id", "status", "previsao_de_entrega" });

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_encomenda_encomenda_id_ordem",
                table: "itens_de_encomenda",
                columns: new[] { "encomenda_id", "ordem" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_encomenda_sku_id",
                table: "itens_de_encomenda",
                column: "sku_id");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("encomendas"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_encomenda"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "itens_de_encomenda");

            migrationBuilder.DropTable(
                name: "encomendas");
        }
    }
}
