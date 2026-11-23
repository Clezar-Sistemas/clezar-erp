using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FichasRegistroDeFichas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "fichas",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    revendedor_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data_de_envio = table.Column<DateOnly>(type: "date", nullable: false),
                    prazo_de_acerto = table.Column<DateOnly>(type: "date", nullable: true),
                    comissao_percentual = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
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
                    table.PrimaryKey("pk_fichas", x => x.id);
                    table.CheckConstraint("ck_fichas_cancelamento", "(status = 'Cancelada') = (cancelada_em IS NOT NULL AND motivo_do_cancelamento IS NOT NULL)");
                    table.CheckConstraint("ck_fichas_comissao", "comissao_percentual between 0 and 100");
                    table.CheckConstraint("ck_fichas_status", "status IN ('Aberta', 'Parcial', 'Finalizada', 'Cancelada')");
                    table.ForeignKey(
                        name: "fk_fichas_revendedores_revendedor_id",
                        column: x => x.revendedor_id,
                        principalTable: "revendedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "acertos_de_ficha",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    ficha_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    venda_id = table.Column<Guid>(type: "uuid", nullable: true),
                    nova_ficha_id = table.Column<Guid>(type: "uuid", nullable: true),
                    observacao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_acertos_de_ficha", x => x.id);
                    table.ForeignKey(
                        name: "fk_acertos_de_ficha_fichas_ficha_id",
                        column: x => x.ficha_id,
                        principalTable: "fichas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_ficha",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    ficha_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ordem = table.Column<int>(type: "integer", nullable: false),
                    sku_id = table.Column<Guid>(type: "uuid", nullable: false),
                    enviada = table.Column<int>(type: "integer", nullable: false),
                    vendida = table.Column<int>(type: "integer", nullable: false),
                    devolvida = table.Column<int>(type: "integer", nullable: false),
                    transferida = table.Column<int>(type: "integer", nullable: false),
                    preco_unitario = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_ficha", x => x.id);
                    table.CheckConstraint("ck_itens_de_ficha_ordem", "ordem >= 1");
                    table.CheckConstraint("ck_itens_de_ficha_preco", "preco_unitario >= 0");
                    table.CheckConstraint("ck_itens_de_ficha_quantidades", "enviada > 0 AND vendida >= 0 AND devolvida >= 0 AND transferida >= 0 AND vendida + devolvida + transferida <= enviada");
                    table.ForeignKey(
                        name: "fk_itens_de_ficha_fichas_ficha_id",
                        column: x => x.ficha_id,
                        principalTable: "fichas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_itens_de_ficha_skus_sku_id",
                        column: x => x.sku_id,
                        principalTable: "skus",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "itens_de_acerto",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    acerto_id = table.Column<Guid>(type: "uuid", nullable: false),
                    item_de_ficha_id = table.Column<Guid>(type: "uuid", nullable: false),
                    vendida = table.Column<int>(type: "integer", nullable: false),
                    devolvida = table.Column<int>(type: "integer", nullable: false),
                    transferida = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_itens_de_acerto", x => x.id);
                    table.CheckConstraint("ck_itens_de_acerto_quantidades", "vendida >= 0 AND devolvida >= 0 AND transferida >= 0");
                    table.ForeignKey(
                        name: "fk_itens_de_acerto_acertos_de_ficha_acerto_id",
                        column: x => x.acerto_id,
                        principalTable: "acertos_de_ficha",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_itens_de_acerto_itens_de_ficha_item_de_ficha_id",
                        column: x => x.item_de_ficha_id,
                        principalTable: "itens_de_ficha",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_acertos_de_ficha_ficha_id",
                table: "acertos_de_ficha",
                column: "ficha_id");

            migrationBuilder.CreateIndex(
                name: "ix_acertos_de_ficha_venda_id",
                table: "acertos_de_ficha",
                column: "venda_id");

            migrationBuilder.CreateIndex(
                name: "ix_fichas_empresa_id_numero",
                table: "fichas",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_fichas_empresa_id_revendedor_id",
                table: "fichas",
                columns: new[] { "empresa_id", "revendedor_id" });

            migrationBuilder.CreateIndex(
                name: "ix_fichas_empresa_id_status_prazo_de_acerto",
                table: "fichas",
                columns: new[] { "empresa_id", "status", "prazo_de_acerto" });

            migrationBuilder.CreateIndex(
                name: "ix_fichas_revendedor_id",
                table: "fichas",
                column: "revendedor_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_acerto_acerto_id",
                table: "itens_de_acerto",
                column: "acerto_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_acerto_item_de_ficha_id",
                table: "itens_de_acerto",
                column: "item_de_ficha_id");

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_ficha_ficha_id_ordem",
                table: "itens_de_ficha",
                columns: new[] { "ficha_id", "ordem" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_itens_de_ficha_sku_id",
                table: "itens_de_ficha",
                column: "sku_id");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("fichas"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_ficha"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("acertos_de_ficha"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("itens_de_acerto"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "itens_de_acerto");

            migrationBuilder.DropTable(
                name: "acertos_de_ficha");

            migrationBuilder.DropTable(
                name: "itens_de_ficha");

            migrationBuilder.DropTable(
                name: "fichas");
        }
    }
}
