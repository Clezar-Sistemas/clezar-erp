using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FinanceiroContasRecorrentesEVinculoDeBaixas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "criada_pela_conciliacao",
                table: "conciliacoes_de_baixa",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.CreateTable(
                name: "contas_recorrentes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    dia_do_vencimento = table.Column<int>(type: "integer", nullable: false),
                    fornecedor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    categoria_financeira_id = table.Column<Guid>(type: "uuid", nullable: false),
                    inicio = table.Column<DateOnly>(type: "date", nullable: false),
                    fim = table.Column<DateOnly>(type: "date", nullable: true),
                    ultima_competencia = table.Column<DateOnly>(type: "date", nullable: true),
                    observacao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_contas_recorrentes", x => x.id);
                    table.CheckConstraint("ck_contas_recorrentes_dia", "dia_do_vencimento between 1 and 31");
                    table.CheckConstraint("ck_contas_recorrentes_valor", "valor > 0");
                    table.ForeignKey(
                        name: "fk_contas_recorrentes_categorias_financeiras_categoria_finance",
                        column: x => x.categoria_financeira_id,
                        principalTable: "categorias_financeiras",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_contas_recorrentes_fornecedores_fornecedor_id",
                        column: x => x.fornecedor_id,
                        principalTable: "fornecedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_contas_recorrentes_categoria_financeira_id",
                table: "contas_recorrentes",
                column: "categoria_financeira_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_recorrentes_fornecedor_id",
                table: "contas_recorrentes",
                column: "fornecedor_id");

            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_contas_recorrentes_empresa_id_nome ON contas_recorrentes (empresa_id, lower(nome));");
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("contas_recorrentes"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "contas_recorrentes");

            migrationBuilder.DropColumn(
                name: "criada_pela_conciliacao",
                table: "conciliacoes_de_baixa");
        }
    }
}
