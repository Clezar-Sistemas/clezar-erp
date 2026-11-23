using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class ComprasRegistroDeCompras : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "compras",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    fornecedor_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    documento_do_fornecedor = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    condicao_de_pagamento_id = table.Column<Guid>(type: "uuid", nullable: false),
                    categoria_financeira_id = table.Column<Guid>(type: "uuid", nullable: false),
                    desconto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    frete = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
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
                    table.PrimaryKey("pk_compras", x => x.id);
                    table.CheckConstraint("ck_compras_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
                    table.CheckConstraint("ck_compras_status", "status IN ('Registrada', 'Cancelada')");
                    table.CheckConstraint("ck_compras_valores", "desconto >= 0 AND frete >= 0 AND total > 0");
                    table.ForeignKey(
                        name: "fk_compras_categorias_financeiras_categoria_financeira_id",
                        column: x => x.categoria_financeira_id,
                        principalTable: "categorias_financeiras",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_compras_condicoes_de_pagamento_condicao_de_pagamento_id",
                        column: x => x.condicao_de_pagamento_id,
                        principalTable: "condicoes_de_pagamento",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_compras_fornecedores_fornecedor_id",
                        column: x => x.fornecedor_id,
                        principalTable: "fornecedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_compra",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    compra_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ordem = table.Column<int>(type: "integer", nullable: false),
                    descricao = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    unidade = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    quantidade = table.Column<decimal>(type: "numeric(14,3)", precision: 14, scale: 3, nullable: false),
                    valor_unitario = table.Column<decimal>(type: "numeric(14,4)", precision: 14, scale: 4, nullable: false),
                    total = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_compra", x => x.id);
                    table.CheckConstraint("ck_itens_de_compra_ordem", "ordem >= 1");
                    table.CheckConstraint("ck_itens_de_compra_valores", "quantidade > 0 AND valor_unitario >= 0 AND total >= 0");
                    table.ForeignKey(
                        name: "fk_itens_de_compra_compras_compra_id",
                        column: x => x.compra_id,
                        principalTable: "compras",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_compras_categoria_financeira_id",
                table: "compras",
                column: "categoria_financeira_id");

            migrationBuilder.CreateIndex(
                name: "ix_compras_condicao_de_pagamento_id",
                table: "compras",
                column: "condicao_de_pagamento_id");

            migrationBuilder.CreateIndex(
                name: "ix_compras_empresa_id_data",
                table: "compras",
                columns: new[] { "empresa_id", "data" });

            migrationBuilder.CreateIndex(
                name: "ix_compras_empresa_id_fornecedor_id",
                table: "compras",
                columns: new[] { "empresa_id", "fornecedor_id" });

            migrationBuilder.CreateIndex(
                name: "ix_compras_empresa_id_numero",
                table: "compras",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_compras_fornecedor_id",
                table: "compras",
                column: "fornecedor_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_compra_compra_id_ordem",
                table: "itens_de_compra",
                columns: new[] { "compra_id", "ordem" },
                unique: true);

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("compras"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_compra"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "itens_de_compra");

            migrationBuilder.DropTable(
                name: "compras");
        }
    }
}
