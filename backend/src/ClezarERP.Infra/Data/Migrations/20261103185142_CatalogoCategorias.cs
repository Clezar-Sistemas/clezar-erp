using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class CatalogoCategorias : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "categorias",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    parent_id = table.Column<Guid>(type: "uuid", nullable: true),
                    ativo = table.Column<bool>(type: "boolean", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_categorias", x => x.id);
                    table.CheckConstraint("ck_categorias_pai_diferente", "parent_id IS NULL OR parent_id <> id");
                    table.ForeignKey(
                        name: "fk_categorias_categorias_parent_id",
                        column: x => x.parent_id,
                        principalTable: "categorias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_categorias_parent_id",
                table: "categorias",
                column: "parent_id");

            // Nome único entre irmãs (mesma empresa e mesmo pai; raízes têm pai nulo), sem diferenciar maiúsculas de minúsculas.
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_categorias_empresa_id_parent_id_nome ON categorias (empresa_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(nome));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("categorias"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "categorias");
        }
    }
}
