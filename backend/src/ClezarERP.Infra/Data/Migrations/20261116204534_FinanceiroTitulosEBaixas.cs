using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FinanceiroTitulosEBaixas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "contas_a_pagar",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    fornecedor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    descricao = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    parcela = table.Column<int>(type: "integer", nullable: false),
                    total_de_parcelas = table.Column<int>(type: "integer", nullable: false),
                    vencimento = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    valor_baixado = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    categoria_financeira_id = table.Column<Guid>(type: "uuid", nullable: true),
                    origem_tipo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    origem_id = table.Column<Guid>(type: "uuid", nullable: true),
                    observacao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_contas_a_pagar", x => x.id);
                    table.CheckConstraint("ck_contas_a_pagar_baixado", "valor_baixado >= 0 AND valor_baixado <= valor");
                    table.CheckConstraint("ck_contas_a_pagar_parcela", "total_de_parcelas >= 1 AND parcela BETWEEN 1 AND total_de_parcelas");
                    table.CheckConstraint("ck_contas_a_pagar_status", "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado')");
                    table.CheckConstraint("ck_contas_a_pagar_valor", "valor > 0");
                    table.ForeignKey(
                        name: "fk_contas_a_pagar_categorias_financeiras_categoria_financeira_",
                        column: x => x.categoria_financeira_id,
                        principalTable: "categorias_financeiras",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_contas_a_pagar_fornecedores_fornecedor_id",
                        column: x => x.fornecedor_id,
                        principalTable: "fornecedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "contas_a_receber",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    cliente_id = table.Column<Guid>(type: "uuid", nullable: true),
                    revendedor_id = table.Column<Guid>(type: "uuid", nullable: true),
                    meio_de_pagamento_id = table.Column<Guid>(type: "uuid", nullable: true),
                    bandeira = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    parcelas_no_cartao = table.Column<int>(type: "integer", nullable: true),
                    taxa_percentual = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    valor_liquido_previsto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero = table.Column<long>(type: "bigint", nullable: false),
                    descricao = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    parcela = table.Column<int>(type: "integer", nullable: false),
                    total_de_parcelas = table.Column<int>(type: "integer", nullable: false),
                    vencimento = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    valor_baixado = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    categoria_financeira_id = table.Column<Guid>(type: "uuid", nullable: true),
                    origem_tipo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    origem_id = table.Column<Guid>(type: "uuid", nullable: true),
                    observacao = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_contas_a_receber", x => x.id);
                    table.CheckConstraint("ck_contas_a_receber_baixado", "valor_baixado >= 0 AND valor_baixado <= valor");
                    table.CheckConstraint("ck_contas_a_receber_parcela", "total_de_parcelas >= 1 AND parcela BETWEEN 1 AND total_de_parcelas");
                    table.CheckConstraint("ck_contas_a_receber_pessoa", "(cliente_id IS NULL) <> (revendedor_id IS NULL)");
                    table.CheckConstraint("ck_contas_a_receber_status", "status IN ('Aberto', 'Parcial', 'Quitado', 'Cancelado')");
                    table.CheckConstraint("ck_contas_a_receber_taxa", "taxa_percentual IS NULL OR taxa_percentual BETWEEN 0 AND 100");
                    table.CheckConstraint("ck_contas_a_receber_valor", "valor > 0");
                    table.ForeignKey(
                        name: "fk_contas_a_receber_categorias_financeiras_categoria_financeir",
                        column: x => x.categoria_financeira_id,
                        principalTable: "categorias_financeiras",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_contas_a_receber_clientes_cliente_id",
                        column: x => x.cliente_id,
                        principalTable: "clientes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_contas_a_receber_meios_de_pagamento_meio_de_pagamento_id",
                        column: x => x.meio_de_pagamento_id,
                        principalTable: "meios_de_pagamento",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_contas_a_receber_revendedores_revendedor_id",
                        column: x => x.revendedor_id,
                        principalTable: "revendedores",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "lancamentos_de_conta",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    descricao = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    origem_tipo = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: true),
                    origem_id = table.Column<Guid>(type: "uuid", nullable: true),
                    transferencia_id = table.Column<Guid>(type: "uuid", nullable: true),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lancamentos_de_conta", x => x.id);
                    table.CheckConstraint("ck_lancamentos_de_conta_valor", "valor <> 0");
                    table.ForeignKey(
                        name: "fk_lancamentos_de_conta_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "baixas_de_pagar",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_pagar_id = table.Column<Guid>(type: "uuid", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    juros = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    multa = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    desconto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    meio_de_pagamento_id = table.Column<Guid>(type: "uuid", nullable: true),
                    observacao = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_baixas_de_pagar", x => x.id);
                    table.CheckConstraint("ck_baixas_de_pagar_acrescimos", "juros >= 0 AND multa >= 0 AND desconto >= 0");
                    table.CheckConstraint("ck_baixas_de_pagar_valor", "valor > 0");
                    table.ForeignKey(
                        name: "fk_baixas_de_pagar_contas_a_pagar_conta_pagar_id",
                        column: x => x.conta_pagar_id,
                        principalTable: "contas_a_pagar",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_baixas_de_pagar_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_baixas_de_pagar_meios_de_pagamento_meio_de_pagamento_id",
                        column: x => x.meio_de_pagamento_id,
                        principalTable: "meios_de_pagamento",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "baixas_de_receber",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_receber_id = table.Column<Guid>(type: "uuid", nullable: false),
                    taxa = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    data = table.Column<DateOnly>(type: "date", nullable: false),
                    valor = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    juros = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    multa = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    desconto = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: false),
                    meio_de_pagamento_id = table.Column<Guid>(type: "uuid", nullable: true),
                    observacao = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_baixas_de_receber", x => x.id);
                    table.CheckConstraint("ck_baixas_de_receber_acrescimos", "juros >= 0 AND multa >= 0 AND desconto >= 0");
                    table.CheckConstraint("ck_baixas_de_receber_taxa", "taxa >= 0");
                    table.CheckConstraint("ck_baixas_de_receber_valor", "valor > 0");
                    table.ForeignKey(
                        name: "fk_baixas_de_receber_contas_a_receber_conta_receber_id",
                        column: x => x.conta_receber_id,
                        principalTable: "contas_a_receber",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_baixas_de_receber_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_baixas_de_receber_meios_de_pagamento_meio_de_pagamento_id",
                        column: x => x.meio_de_pagamento_id,
                        principalTable: "meios_de_pagamento",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_pagar_conta_bancaria_id",
                table: "baixas_de_pagar",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_pagar_conta_pagar_id",
                table: "baixas_de_pagar",
                column: "conta_pagar_id");

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_pagar_meio_de_pagamento_id",
                table: "baixas_de_pagar",
                column: "meio_de_pagamento_id");

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_receber_conta_bancaria_id",
                table: "baixas_de_receber",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_receber_conta_receber_id",
                table: "baixas_de_receber",
                column: "conta_receber_id");

            migrationBuilder.CreateIndex(
                name: "ix_baixas_de_receber_meio_de_pagamento_id",
                table: "baixas_de_receber",
                column: "meio_de_pagamento_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_categoria_financeira_id",
                table: "contas_a_pagar",
                column: "categoria_financeira_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_empresa_id_numero",
                table: "contas_a_pagar",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_empresa_id_origem_tipo_origem_id",
                table: "contas_a_pagar",
                columns: new[] { "empresa_id", "origem_tipo", "origem_id" });

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_empresa_id_status_vencimento",
                table: "contas_a_pagar",
                columns: new[] { "empresa_id", "status", "vencimento" });

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_pagar_fornecedor_id",
                table: "contas_a_pagar",
                column: "fornecedor_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_categoria_financeira_id",
                table: "contas_a_receber",
                column: "categoria_financeira_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_cliente_id",
                table: "contas_a_receber",
                column: "cliente_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_empresa_id_numero",
                table: "contas_a_receber",
                columns: new[] { "empresa_id", "numero" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_empresa_id_origem_tipo_origem_id",
                table: "contas_a_receber",
                columns: new[] { "empresa_id", "origem_tipo", "origem_id" });

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_empresa_id_status_vencimento",
                table: "contas_a_receber",
                columns: new[] { "empresa_id", "status", "vencimento" });

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_meio_de_pagamento_id",
                table: "contas_a_receber",
                column: "meio_de_pagamento_id");

            migrationBuilder.CreateIndex(
                name: "ix_contas_a_receber_revendedor_id",
                table: "contas_a_receber",
                column: "revendedor_id");

            migrationBuilder.CreateIndex(
                name: "ix_lancamentos_de_conta_conta_bancaria_id",
                table: "lancamentos_de_conta",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_lancamentos_de_conta_empresa_id_conta_bancaria_id_data",
                table: "lancamentos_de_conta",
                columns: new[] { "empresa_id", "conta_bancaria_id", "data" });

            migrationBuilder.CreateIndex(
                name: "ix_lancamentos_de_conta_empresa_id_origem_tipo_origem_id",
                table: "lancamentos_de_conta",
                columns: new[] { "empresa_id", "origem_tipo", "origem_id" });

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("contas_a_receber"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("contas_a_pagar"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("baixas_de_receber"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("baixas_de_pagar"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("lancamentos_de_conta"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "baixas_de_pagar");

            migrationBuilder.DropTable(
                name: "baixas_de_receber");

            migrationBuilder.DropTable(
                name: "lancamentos_de_conta");

            migrationBuilder.DropTable(
                name: "contas_a_pagar");

            migrationBuilder.DropTable(
                name: "contas_a_receber");
        }
    }
}
