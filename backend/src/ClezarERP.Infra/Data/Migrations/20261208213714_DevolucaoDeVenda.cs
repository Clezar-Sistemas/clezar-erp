using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class DevolucaoDeVenda : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "devolucoes_de_venda",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    venda_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    motivo = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    valor_das_pecas = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    valor_abatido = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    valor_estornado = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: true),
                    venda_de_troca_id = table.Column<Guid>(type: "uuid", nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_devolucoes_de_venda", x => x.id);
                    table.CheckConstraint("ck_devolucoes_de_venda_valores", "valor_das_pecas >= 0 AND valor_abatido >= 0 AND valor_estornado >= 0");
                    table.ForeignKey(
                        name: "fk_devolucoes_de_venda_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_devolucoes_de_venda_vendas_venda_de_troca_id",
                        column: x => x.venda_de_troca_id,
                        principalTable: "vendas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_devolucoes_de_venda_vendas_venda_id",
                        column: x => x.venda_id,
                        principalTable: "vendas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_devolucao",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    devolucao_id = table.Column<Guid>(type: "uuid", nullable: false),
                    item_de_venda_id = table.Column<Guid>(type: "uuid", nullable: false),
                    quantidade = table.Column<int>(type: "integer", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_devolucao", x => x.id);
                    table.CheckConstraint("ck_itens_de_devolucao_valores", "quantidade > 0 AND valor >= 0");
                    table.ForeignKey(
                        name: "fk_itens_de_devolucao_devolucoes_de_venda_devolucao_id",
                        column: x => x.devolucao_id,
                        principalTable: "devolucoes_de_venda",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_itens_de_devolucao_itens_de_venda_item_de_venda_id",
                        column: x => x.item_de_venda_id,
                        principalTable: "itens_de_venda",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_devolucoes_de_venda_conta_bancaria_id",
                table: "devolucoes_de_venda",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_devolucoes_de_venda_empresa_id_data",
                table: "devolucoes_de_venda",
                columns: new[] { "empresa_id", "data" });

            migrationBuilder.CreateIndex(
                name: "ix_devolucoes_de_venda_empresa_id_numero",
                table: "devolucoes_de_venda",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_devolucoes_de_venda_venda_de_troca_id",
                table: "devolucoes_de_venda",
                column: "venda_de_troca_id");

            migrationBuilder.CreateIndex(
                name: "ix_devolucoes_de_venda_venda_id",
                table: "devolucoes_de_venda",
                column: "venda_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_devolucao_devolucao_id",
                table: "itens_de_devolucao",
                column: "devolucao_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_devolucao_item_de_venda_id",
                table: "itens_de_devolucao",
                column: "item_de_venda_id");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("devolucoes_de_venda"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_devolucao"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "itens_de_devolucao");

            migrationBuilder.DropTable(
                name: "devolucoes_de_venda");
        }
    }
}
