using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class MeiosDePagamentoCadastraveis : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_taxas_de_cartao_configuracoes_do_meio_configuracao_do_meio_",
                table: "taxas_de_cartao");

            migrationBuilder.DropTable(
                name: "configuracoes_do_meio");

            migrationBuilder.DropIndex(
                name: "ix_taxas_de_cartao_configuracao_do_meio_id_metodo_bandeira_par",
                table: "taxas_de_cartao");

            migrationBuilder.DropCheckConstraint(
                name: "ck_taxas_de_cartao_debito",
                table: "taxas_de_cartao");

            migrationBuilder.DropCheckConstraint(
                name: "ck_taxas_de_cartao_metodo",
                table: "taxas_de_cartao");

            migrationBuilder.DropColumn(
                name: "metodo",
                table: "taxas_de_cartao");

            migrationBuilder.RenameColumn(
                name: "configuracao_do_meio_id",
                table: "taxas_de_cartao",
                newName: "meio_de_pagamento_id");

            migrationBuilder.CreateTable(
                name: "meios_de_pagamento",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    aceita_parcelas = table.Column<bool>(type: "boolean", nullable: false),
                    quem_paga_a_taxa = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    aguarda_conciliacao = table.Column<bool>(type: "boolean", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: true),
                    prazo_em_dias_uteis = table.Column<int>(type: "integer", nullable: false),
                    modo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_meios_de_pagamento", x => x.id);
                    table.CheckConstraint("ck_meios_de_pagamento_parcelas", "not aceita_parcelas or tipo in ('CartaoDeCredito', 'Boleto')");
                    table.CheckConstraint("ck_meios_de_pagamento_prazo", "prazo_em_dias_uteis between 0 and 365");
                    table.ForeignKey(
                        name: "fk_meios_de_pagamento_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_taxas_de_cartao_meio_de_pagamento_id_bandeira_parcelas",
                table: "taxas_de_cartao",
                columns: new[] { "meio_de_pagamento_id", "bandeira", "parcelas" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_meios_de_pagamento_conta_bancaria_id",
                table: "meios_de_pagamento",
                column: "conta_bancaria_id");

            migrationBuilder.AddForeignKey(
                name: "fk_taxas_de_cartao_meios_de_pagamento_meio_de_pagamento_id",
                table: "taxas_de_cartao",
                column: "meio_de_pagamento_id",
                principalTable: "meios_de_pagamento",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);

            // Nome único por empresa sem diferenciar maiúsculas de minúsculas (o EF não modela índice sobre expressão).
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_meios_de_pagamento_empresa_id_nome ON meios_de_pagamento (empresa_id, lower(nome));");
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("meios_de_pagamento"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_taxas_de_cartao_meios_de_pagamento_meio_de_pagamento_id",
                table: "taxas_de_cartao");

            migrationBuilder.DropTable(
                name: "meios_de_pagamento");

            migrationBuilder.DropIndex(
                name: "ix_taxas_de_cartao_meio_de_pagamento_id_bandeira_parcelas",
                table: "taxas_de_cartao");

            migrationBuilder.RenameColumn(
                name: "meio_de_pagamento_id",
                table: "taxas_de_cartao",
                newName: "configuracao_do_meio_id");

            migrationBuilder.AddColumn<string>(
                name: "metodo",
                table: "taxas_de_cartao",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "configuracoes_do_meio",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: true),
                    aceita_parcelas = table.Column<bool>(type: "boolean", nullable: false),
                    aguarda_conciliacao = table.Column<bool>(type: "boolean", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    meio = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    modo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    prazo_em_dias_uteis = table.Column<int>(type: "integer", nullable: false),
                    quem_paga_a_taxa = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_configuracoes_do_meio", x => x.id);
                    table.CheckConstraint("ck_configuracoes_do_meio_prazo", "prazo_em_dias_uteis between 0 and 365");
                    table.ForeignKey(
                        name: "fk_configuracoes_do_meio_contas_bancarias_conta_bancaria_id",
                        column: x => x.conta_bancaria_id,
                        principalTable: "contas_bancarias",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_taxas_de_cartao_configuracao_do_meio_id_metodo_bandeira_par",
                table: "taxas_de_cartao",
                columns: new[] { "configuracao_do_meio_id", "metodo", "bandeira", "parcelas" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_taxas_de_cartao_debito",
                table: "taxas_de_cartao",
                sql: "metodo <> 'CartaoDeDebito' or parcelas = 1");

            migrationBuilder.AddCheckConstraint(
                name: "ck_taxas_de_cartao_metodo",
                table: "taxas_de_cartao",
                sql: "metodo in ('CartaoDeDebito', 'CartaoDeCredito')");

            migrationBuilder.CreateIndex(
                name: "ix_configuracoes_do_meio_conta_bancaria_id",
                table: "configuracoes_do_meio",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_configuracoes_do_meio_empresa_id_meio",
                table: "configuracoes_do_meio",
                columns: new[] { "empresa_id", "meio" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "fk_taxas_de_cartao_configuracoes_do_meio_configuracao_do_meio_",
                table: "taxas_de_cartao",
                column: "configuracao_do_meio_id",
                principalTable: "configuracoes_do_meio",
                principalColumn: "id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
