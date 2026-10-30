using System;
using ClezarERP.Infra.Comum.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class NumeracaoPorEmpresa : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "sequencias_numeracao",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    tipo = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    ultimo = table.Column<long>(type: "bigint", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_sequencias_numeracao", x => x.id);
                    table.CheckConstraint("ck_sequencias_numeracao_ultimo", "ultimo >= 0");
                });

            migrationBuilder.CreateIndex(
                name: "ix_sequencias_numeracao_empresa_id_tipo",
                table: "sequencias_numeracao",
                columns: new[] { "empresa_id", "tipo" },
                unique: true);

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("sequencias_numeracao"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "sequencias_numeracao");
        }
    }
}
