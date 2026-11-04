using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CatalogoGradesETamanhos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "grades",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_grades", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "tamanhos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    grade_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    ordem = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_tamanhos", x => x.id);
                    table.CheckConstraint("ck_tamanhos_ordem", "ordem >= 0");
                    table.ForeignKey(
                        name: "fk_tamanhos_grades_grade_id",
                        column: x => x.grade_id,
                        principalTable: "grades",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_tamanhos_grade_id_ordem",
                table: "tamanhos",
                columns: new[] { "grade_id", "ordem" });

            // Nomes únicos sem diferenciar maiúsculas de minúsculas (o EF não modela índice sobre expressão):
            // a grade, por empresa; o tamanho, dentro da grade.
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_grades_empresa_id_nome ON grades (empresa_id, lower(nome));");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_tamanhos_grade_id_nome ON tamanhos (grade_id, lower(nome));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("grades"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("tamanhos"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "tamanhos");

            migrationBuilder.DropTable(
                name: "grades");
        }
    }
}
