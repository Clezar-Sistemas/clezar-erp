using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FinanceiroImportacaoOfxEConciliacao : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "extratos_importados",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome_do_arquivo = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    inicio = table.Column<DateOnly>(type: "date", nullable: true),
                    fim = table.Column<DateOnly>(type: "date", nullable: true),
                    transacoes = table.Column<int>(type: "integer", nullable: false),
                    novas = table.Column<int>(type: "integer", nullable: false),
                    repetidas = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_extratos_importados", x => x.id);
                    table.ForeignKey(
                        name: "fk_extratos_importados_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "transacoes_bancarias",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    extrato_importado_id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    fitid = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    descricao = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    motivo = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    resolvida_em = table.Column<DateOnly>(type: "date", nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_transacoes_bancarias", x => x.id);
                    table.CheckConstraint("ck_transacoes_bancarias_valor", "valor <> 0");
                    table.ForeignKey(
                        name: "fk_transacoes_bancarias_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_transacoes_bancarias_extratos_importados_extrato_importado_",
                        column: x => x.extrato_importado_id,
                        principalTable: "extratos_importados",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "conciliacoes_de_baixa",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    transacao_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    baixa_tipo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    baixa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conciliacoes_de_baixa", x => x.id);
                    table.ForeignKey(
                        name: "fk_conciliacoes_de_baixa_transacoes_bancarias_transacao_bancar",
                        column: x => x.transacao_bancaria_id,
                        principalTable: "transacoes_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_conciliacoes_de_baixa_empresa_id_baixa_tipo_baixa_id",
                table: "conciliacoes_de_baixa",
                columns: new[] { "empresa_id", "baixa_tipo", "baixa_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_conciliacoes_de_baixa_transacao_bancaria_id",
                table: "conciliacoes_de_baixa",
                column: "transacao_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_extratos_importados_conta_bancaria_id",
                table: "extratos_importados",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_extratos_importados_empresa_id_conta_bancaria_id_criado_em",
                table: "extratos_importados",
                columns: new[] { "empresa_id", "conta_bancaria_id", "criado_em" });

            migrationBuilder.CreateIndex(
                name: "ix_transacoes_bancarias_conta_bancaria_id",
                table: "transacoes_bancarias",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_transacoes_bancarias_empresa_id_conta_bancaria_id_fitid",
                table: "transacoes_bancarias",
                columns: new[] { "empresa_id", "conta_bancaria_id", "fitid" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_transacoes_bancarias_empresa_id_conta_bancaria_id_status_da",
                table: "transacoes_bancarias",
                columns: new[] { "empresa_id", "conta_bancaria_id", "status", "data" });

            migrationBuilder.CreateIndex(
                name: "ix_transacoes_bancarias_extrato_importado_id",
                table: "transacoes_bancarias",
                column: "extrato_importado_id");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("extratos_importados"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("transacoes_bancarias"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("conciliacoes_de_baixa"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "conciliacoes_de_baixa");

            migrationBuilder.DropTable(
                name: "transacoes_bancarias");

            migrationBuilder.DropTable(
                name: "extratos_importados");
        }
    }
}
