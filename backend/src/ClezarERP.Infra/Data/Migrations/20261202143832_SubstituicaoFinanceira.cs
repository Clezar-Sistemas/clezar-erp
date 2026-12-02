using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class SubstituicaoFinanceira : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_status",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_pagar_status",
                table: "contas_a_pagar");

            migrationBuilder.AddColumn<Guid>(
                name: "operadora_id",
                table: "meios_de_pagamento",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "operadora_id",
                table: "contas_a_receber",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "substituicao_de_origem_id",
                table: "contas_a_receber",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "substituicao_id",
                table: "contas_a_receber",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "operadoras",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_operadoras", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "substituicoes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    automatica = table.Column<bool>(type: "boolean", nullable: false),
                    valor_substituido = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    valor_novo = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    observacao = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_substituicoes", x => x.id);
                    table.CheckConstraint("ck_substituicoes_valores", "valor_substituido > 0 AND valor_novo > 0");
                });

            migrationBuilder.CreateIndex(
                name: "ix_meios_de_pagamento_operadora_id",
                table: "meios_de_pagamento",
                column: "operadora_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_operadora_id",
                table: "contas_a_receber",
                column: "operadora_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_substituicao_de_origem_id",
                table: "contas_a_receber",
                column: "substituicao_de_origem_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_substituicao_id",
                table: "contas_a_receber",
                column: "substituicao_id");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "num_nonnulls(cliente_id, revendedor_id, operadora_id) <= 1");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_status",
                table: "contas_a_receber",
                sql: "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado', 'Substituido')");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_substituicao",
                table: "contas_a_receber",
                sql: "(status = 'Substituido') = (substituicao_id IS NOT NULL) OR status = 'Cancelado'");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_pagar_status",
                table: "contas_a_pagar",
                sql: "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado', 'Substituido')");

            migrationBuilder.CreateIndex(
                name: "ix_substituicoes_empresa_id_numero",
                table: "substituicoes",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "fk_contas_a_receber_operadoras_operadora_id",
                table: "contas_a_receber",
                column: "operadora_id",
                principalTable: "operadoras",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_contas_a_receber_substituicoes_substituicao_de_origem_id",
                table: "contas_a_receber",
                column: "substituicao_de_origem_id",
                principalTable: "substituicoes",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_contas_a_receber_substituicoes_substituicao_id",
                table: "contas_a_receber",
                column: "substituicao_id",
                principalTable: "substituicoes",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "fk_meios_de_pagamento_operadoras_operadora_id",
                table: "meios_de_pagamento",
                column: "operadora_id",
                principalTable: "operadoras",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_operadoras_empresa_id_nome ON operadoras (empresa_id, lower(nome));");
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("operadoras"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("substituicoes"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_contas_a_receber_operadoras_operadora_id",
                table: "contas_a_receber");

            migrationBuilder.DropForeignKey(
                name: "fk_contas_a_receber_substituicoes_substituicao_de_origem_id",
                table: "contas_a_receber");

            migrationBuilder.DropForeignKey(
                name: "fk_contas_a_receber_substituicoes_substituicao_id",
                table: "contas_a_receber");

            migrationBuilder.DropForeignKey(
                name: "fk_meios_de_pagamento_operadoras_operadora_id",
                table: "meios_de_pagamento");

            migrationBuilder.DropTable(
                name: "operadoras");

            migrationBuilder.DropTable(
                name: "substituicoes");

            migrationBuilder.DropIndex(
                name: "ix_meios_de_pagamento_operadora_id",
                table: "meios_de_pagamento");

            migrationBuilder.DropIndex(
                name: "ix_contas_a_receber_operadora_id",
                table: "contas_a_receber");

            migrationBuilder.DropIndex(
                name: "ix_contas_a_receber_substituicao_de_origem_id",
                table: "contas_a_receber");

            migrationBuilder.DropIndex(
                name: "ix_contas_a_receber_substituicao_id",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_status",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_receber_substituicao",
                table: "contas_a_receber");

            migrationBuilder.DropCheckConstraint(
                name: "ck_contas_a_pagar_status",
                table: "contas_a_pagar");

            migrationBuilder.DropColumn(
                name: "operadora_id",
                table: "meios_de_pagamento");

            migrationBuilder.DropColumn(
                name: "operadora_id",
                table: "contas_a_receber");

            migrationBuilder.DropColumn(
                name: "substituicao_de_origem_id",
                table: "contas_a_receber");

            migrationBuilder.DropColumn(
                name: "substituicao_id",
                table: "contas_a_receber");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_pessoa",
                table: "contas_a_receber",
                sql: "NOT (cliente_id IS NOT NULL AND revendedor_id IS NOT NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_receber_status",
                table: "contas_a_receber",
                sql: "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado')");

            migrationBuilder.AddCheckConstraint(
                name: "ck_contas_a_pagar_status",
                table: "contas_a_pagar",
                sql: "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado')");
        }
    }
}
