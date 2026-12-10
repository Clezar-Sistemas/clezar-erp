using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class PagadorNoTitulo : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "pagador_id",
                table: "contas_a_receber",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "pagador_nome",
                table: "contas_a_receber",
                type: "text",
                nullable: false,
                defaultValue: "");

            // O pagador gravado no título, para relatório: o banco o preenche em toda inclusão e alteração.
            migrationBuilder.Sql("""
                CREATE FUNCTION preencher_pagador_do_titulo() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    NEW.pagador_id := COALESCE(NEW.operadora_id, NEW.cliente_id, NEW.revendedor_id);
                    NEW.pagador_nome := COALESCE(
                        (SELECT nome FROM operadoras WHERE id = NEW.operadora_id),
                        (SELECT nome FROM clientes WHERE id = NEW.cliente_id),
                        (SELECT nome FROM revendedores WHERE id = NEW.revendedor_id),
                        'Consumidor final');
                    RETURN NEW;
                END $$;

                CREATE TRIGGER pagador_do_titulo BEFORE INSERT OR UPDATE ON contas_a_receber
                    FOR EACH ROW EXECUTE FUNCTION preencher_pagador_do_titulo();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("DROP TRIGGER pagador_do_titulo ON contas_a_receber; DROP FUNCTION preencher_pagador_do_titulo();");

            migrationBuilder.DropColumn(
                name: "pagador_id",
                table: "contas_a_receber");

            migrationBuilder.DropColumn(
                name: "pagador_nome",
                table: "contas_a_receber");
        }
    }
}
