using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CatalogoProdutosESkus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "produtos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    referencia = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    nome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    marca_id = table.Column<Guid>(type: "uuid", nullable: false),
                    categoria_id = table.Column<Guid>(type: "uuid", nullable: true),
                    colecao_id = table.Column<Guid>(type: "uuid", nullable: true),
                    composicao = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    fechado = table.Column<bool>(type: "boolean", nullable: false),
                    grade_id = table.Column<Guid>(type: "uuid", nullable: false),
                    preco_varejo = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                    preco_atacado = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                    custo = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: true),
                    ativo = table.Column<bool>(type: "boolean", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_produtos", x => x.id);
                    table.CheckConstraint("ck_produtos_custo", "custo is null or custo >= 0");
                    table.CheckConstraint("ck_produtos_preco_atacado", "preco_atacado >= 0");
                    table.CheckConstraint("ck_produtos_preco_varejo", "preco_varejo >= 0");
                    table.ForeignKey(
                        name: "fk_produtos_categorias_categoria_id",
                        column: x => x.categoria_id,
                        principalTable: "categorias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_produtos_colecoes_colecao_id",
                        column: x => x.colecao_id,
                        principalTable: "colecoes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_produtos_grades_grade_id",
                        column: x => x.grade_id,
                        principalTable: "grades",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_produtos_marcas_marca_id",
                        column: x => x.marca_id,
                        principalTable: "marcas",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "skus",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    produto_id = table.Column<Guid>(type: "uuid", nullable: false),
                    tamanho_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_skus", x => x.id);
                    table.ForeignKey(
                        name: "fk_skus_produtos_produto_id",
                        column: x => x.produto_id,
                        principalTable: "produtos",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_skus_tamanhos_tamanho_id",
                        column: x => x.tamanho_id,
                        principalTable: "tamanhos",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_produtos_categoria_id",
                table: "produtos",
                column: "categoria_id");

            migrationBuilder.CreateIndex(
                name: "ix_produtos_colecao_id",
                table: "produtos",
                column: "colecao_id");

            migrationBuilder.CreateIndex(
                name: "ix_produtos_grade_id",
                table: "produtos",
                column: "grade_id");

            migrationBuilder.CreateIndex(
                name: "ix_produtos_marca_id",
                table: "produtos",
                column: "marca_id");

            migrationBuilder.CreateIndex(
                name: "ix_skus_produto_id_tamanho_id",
                table: "skus",
                columns: new[] { "produto_id", "tamanho_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_skus_tamanho_id",
                table: "skus",
                column: "tamanho_id");

            // Referência única por empresa, sem diferenciar maiúsculas de minúsculas (o EF não modela índice sobre expressão).
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_produtos_empresa_id_referencia ON produtos (empresa_id, lower(referencia));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("produtos"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("skus"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "skus");

            migrationBuilder.DropTable(
                name: "produtos");
        }
    }
}
