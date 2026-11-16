using System;
using ClezarERP.Infra.Tenancy;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClezarERP.Infra.Data.Migrations
{
    /// <inheritdoc />
    public partial class FinanceiroCadastrosDeApoio : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "bancos",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    codigo = table.Column<string>(type: "character varying(3)", maxLength: 3, nullable: false),
                    ispb = table.Column<string>(type: "character varying(8)", maxLength: 8, nullable: false),
                    nome = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_bancos", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "categorias_financeiras",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    natureza = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_categorias_financeiras", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "condicoes_de_pagamento",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    numero_de_parcelas = table.Column<int>(type: "integer", nullable: false),
                    primeiro_vencimento_em_dias = table.Column<int>(type: "integer", nullable: false),
                    intervalo_em_dias = table.Column<int>(type: "integer", nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_condicoes_de_pagamento", x => x.id);
                    table.CheckConstraint("ck_condicoes_de_pagamento_intervalo", "intervalo_em_dias between 0 and 365");
                    table.CheckConstraint("ck_condicoes_de_pagamento_parcelas", "numero_de_parcelas between 1 and 60");
                    table.CheckConstraint("ck_condicoes_de_pagamento_primeiro_vencimento", "primeiro_vencimento_em_dias between 0 and 365");
                });

            migrationBuilder.CreateTable(
                name: "contas_bancarias",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    tipo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    banco_id = table.Column<Guid>(type: "uuid", nullable: true),
                    agencia = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: true),
                    numero = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    saldo_inicial = table.Column<decimal>(type: "numeric(14,2)", precision: 14, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nome = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ativo = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_contas_bancarias", x => x.id);
                    table.ForeignKey(
                        name: "fk_contas_bancarias_bancos_banco_id",
                        column: x => x.banco_id,
                        principalTable: "bancos",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "configuracoes_do_meio",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    meio = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    aceita_parcelas = table.Column<bool>(type: "boolean", nullable: false),
                    quem_paga_a_taxa = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    aguarda_conciliacao = table.Column<bool>(type: "boolean", nullable: false),
                    conta_bancaria_id = table.Column<Guid>(type: "uuid", nullable: true),
                    prazo_em_dias_uteis = table.Column<int>(type: "integer", nullable: false),
                    modo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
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

            migrationBuilder.CreateTable(
                name: "taxas_de_cartao",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    configuracao_do_meio_id = table.Column<Guid>(type: "uuid", nullable: false),
                    metodo = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    bandeira = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    parcelas = table.Column<int>(type: "integer", nullable: false),
                    taxa_percentual = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    criado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    atualizado_em = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    xmin = table.Column<uint>(type: "xid", rowVersion: true, nullable: false),
                    empresa_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_taxas_de_cartao", x => x.id);
                    table.CheckConstraint("ck_taxas_de_cartao_debito", "metodo <> 'CartaoDeDebito' or parcelas = 1");
                    table.CheckConstraint("ck_taxas_de_cartao_metodo", "metodo in ('CartaoDeDebito', 'CartaoDeCredito')");
                    table.CheckConstraint("ck_taxas_de_cartao_parcelas", "parcelas between 1 and 24");
                    table.CheckConstraint("ck_taxas_de_cartao_percentual", "taxa_percentual between 0 and 100");
                    table.ForeignKey(
                        name: "fk_taxas_de_cartao_configuracoes_do_meio_configuracao_do_meio_",
                        column: x => x.configuracao_do_meio_id,
                        principalTable: "configuracoes_do_meio",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_bancos_codigo",
                table: "bancos",
                column: "codigo",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_configuracoes_do_meio_conta_bancaria_id",
                table: "configuracoes_do_meio",
                column: "conta_bancaria_id");

            migrationBuilder.CreateIndex(
                name: "ix_configuracoes_do_meio_empresa_id_meio",
                table: "configuracoes_do_meio",
                columns: new[] { "empresa_id", "meio" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_contas_bancarias_banco_id",
                table: "contas_bancarias",
                column: "banco_id");

            migrationBuilder.CreateIndex(
                name: "ix_taxas_de_cartao_configuracao_do_meio_id_metodo_bandeira_par",
                table: "taxas_de_cartao",
                columns: new[] { "configuracao_do_meio_id", "metodo", "bandeira", "parcelas" },
                unique: true);

            // Lista de bancos do Brasil (Banco Central), igual para todas as empresas: tabela global, sem empresa_id e sem RLS.
            // É dado de referência, não dado de usuário: quem muda a lista é uma nova migration.
            var momento = new DateTime(2026, 11, 7, 0, 0, 0, DateTimeKind.Utc);
            migrationBuilder.InsertData(
                table: "bancos",
                columns: new[] { "id", "criado_em", "atualizado_em", "codigo", "ispb", "nome" },
                values: new object[,]
                {
                    { Guid.Parse("1ec2cf74-6edb-5681-a4e3-40872aa20303"), momento, momento, "001", "00000000", "Banco do Brasil S.A." },
                    { Guid.Parse("8d9b1fca-b0cb-5cf3-94e8-397d21d7546a"), momento, momento, "003", "04902979", "BANCO DA AMAZONIA S.A." },
                    { Guid.Parse("002dcceb-a6c3-559e-b564-afc4d8601381"), momento, momento, "004", "07237373", "Banco do Nordeste do Brasil S.A." },
                    { Guid.Parse("8e8e6ff2-950a-51c1-9359-348f39562835"), momento, momento, "007", "33657248", "BANCO NACIONAL DE DESENVOLVIMENTO ECONOMICO E SOCIAL" },
                    { Guid.Parse("5394a8f4-46c4-5081-8c0c-efb572984822"), momento, momento, "009", "00394460", "Secretaria do Tesouro Nacional - STN" },
                    { Guid.Parse("a5589661-fec9-5c94-b9af-69b20a815d05"), momento, momento, "010", "81723108", "CREDICOAMO CREDITO RURAL COOPERATIVA" },
                    { Guid.Parse("4f58aa46-be2b-5cb6-bb62-cd13be50a6b6"), momento, momento, "011", "61809182", "UBS (BRASIL) CORRETORA DE VALORES S.A." },
                    { Guid.Parse("4c45e404-539f-5d86-9e99-57ece3885cf1"), momento, momento, "012", "04866275", "Banco Inbursa S.A." },
                    { Guid.Parse("81fa3aba-2d67-5be3-8524-ca929082c48d"), momento, momento, "014", "09274232", "STATE STREET BRASIL S.A. - BANCO COMERCIAL" },
                    { Guid.Parse("22fb1f6c-5d78-505d-b171-c75319b774f6"), momento, momento, "015", "02819125", "UBS BB CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("394e51cc-83b4-5974-8d9a-545ad75b62c3"), momento, momento, "016", "04715685", "COOPERATIVA DE CRÉDITO MÚTUO DOS DESPACHANTES DE TRÂNSITO DE SANTA CATARINA E RIO GRANDE DO SUL - SICOOB CREDITRAN" },
                    { Guid.Parse("5378b962-ef5e-53db-98af-ddd41d343a7c"), momento, momento, "017", "42272526", "BNY Mellon Banco S.A." },
                    { Guid.Parse("21e83ac2-b091-5bdb-bfea-dfbd0ab0a49d"), momento, momento, "018", "57839805", "Banco Tricury S.A." },
                    { Guid.Parse("5fd5259b-9fd3-5f73-a09b-03b9332b0386"), momento, momento, "021", "28127603", "BANESTES S.A. BANCO DO ESTADO DO ESPIRITO SANTO" },
                    { Guid.Parse("cb50ff4e-6e80-575d-9f85-e00d2e225e3e"), momento, momento, "023", "53720128", "CONTA SIMPLES SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("832d05f3-59c1-5afc-8f9c-45344e69d872"), momento, momento, "024", "10866788", "Banco Bandepe S.A." },
                    { Guid.Parse("77990a83-4e86-56bd-9bce-df351af92475"), momento, momento, "025", "03323840", "Banco Alfa S.A." },
                    { Guid.Parse("c380cab7-2b5a-5f31-9f82-26569539bccd"), momento, momento, "033", "90400888", "BANCO SANTANDER (BRASIL) S.A." },
                    { Guid.Parse("1d981cde-9251-5c3f-963b-260871d070f1"), momento, momento, "036", "06271464", "Banco Bradesco BBI S.A." },
                    { Guid.Parse("bd37a810-a2ec-59de-ba3a-cd411ba9ba38"), momento, momento, "037", "04913711", "Banco do Estado do Pará S.A." },
                    { Guid.Parse("86fd6cd6-197a-5956-a6f8-2a6bb747346f"), momento, momento, "040", "03609817", "Banco Cargill S.A." },
                    { Guid.Parse("bc6e8f64-2708-5c4f-9512-f5e6211fcd03"), momento, momento, "041", "92702067", "Banco do Estado do Rio Grande do Sul S.A." },
                    { Guid.Parse("dc033e78-6750-57bc-b7f0-1faff9aafa83"), momento, momento, "047", "13009717", "Banco do Estado de Sergipe S.A." },
                    { Guid.Parse("304a6090-a60b-574f-b868-418c7d5e1ef8"), momento, momento, "060", "04913129", "CONFIDENCE SOCIEDADE CORRETORA DE CAMBIO S.A." },
                    { Guid.Parse("720e74d4-9236-51de-8ff9-8244090a925b"), momento, momento, "063", "04184779", "Banco Bradescard S.A." },
                    { Guid.Parse("b3f11687-99b5-561d-848d-de27c2866365"), momento, momento, "064", "04332281", "GOLDMAN SACHS DO BRASIL BANCO MULTIPLO S.A." },
                    { Guid.Parse("60c426cf-b837-5f3e-9379-fcfbaac697b3"), momento, momento, "065", "48795256", "Banco AndBank (Brasil) S.A." },
                    { Guid.Parse("e9f6a22d-477a-5823-aeb4-8a30a641030c"), momento, momento, "066", "02801938", "BANCO MORGAN STANLEY S.A." },
                    { Guid.Parse("56cb5207-0013-5824-be47-ad68f6c0020e"), momento, momento, "069", "61033106", "Banco Crefisa S.A." },
                    { Guid.Parse("82f8cf45-eb46-5516-a6a0-da2846294418"), momento, momento, "070", "00000208", "BRB - BANCO DE BRASILIA S.A." },
                    { Guid.Parse("ff418dbc-e98e-5f3e-aa40-26e44098291f"), momento, momento, "074", "03017677", "Banco J. Safra S.A." },
                    { Guid.Parse("553e030f-a11a-5431-aeb6-48da6eebb15e"), momento, momento, "075", "03532415", "BANCO ABN AMRO CLEARING S.A." },
                    { Guid.Parse("0db3fc48-68ff-59c4-98c1-0f3521006211"), momento, momento, "076", "07656500", "Banco KDB do Brasil S.A." },
                    { Guid.Parse("717da9d8-6afe-5fc1-9701-b34ae0469d03"), momento, momento, "077", "00416968", "Banco Inter S.A." },
                    { Guid.Parse("b44cf6e8-794b-5279-bd5c-f0054a2bbd38"), momento, momento, "078", "34111187", "Haitong Banco de Investimento do Brasil S.A." },
                    { Guid.Parse("b2d61354-7386-5662-ac7f-c51bf9c74c65"), momento, momento, "079", "09516419", "PICPAY BANK - BANCO MÚLTIPLO S.A" },
                    { Guid.Parse("c5b884c1-9b05-5f8a-a294-8684689bb104"), momento, momento, "080", "73622748", "BT CORRETORA DE CÂMBIO LTDA." },
                    { Guid.Parse("b358973d-b2f3-51ee-bb94-716d5683eb2e"), momento, momento, "081", "10264663", "BancoSeguro S.A." },
                    { Guid.Parse("d6f52bfb-d400-5f9a-8484-2b6d3199f018"), momento, momento, "082", "07679404", "BANCO TOPÁZIO S.A." },
                    { Guid.Parse("7d55e73d-fdab-5512-9d78-4c549995ddbd"), momento, momento, "083", "10690848", "Banco da China Brasil S.A." },
                    { Guid.Parse("17c8a3b5-e970-54d3-8d2c-e88d1ac3010a"), momento, momento, "084", "02398976", "SISPRIME DO BRASIL - COOPERATIVA DE CRÉDITO" },
                    { Guid.Parse("5ed6c12b-2933-5fea-8c51-150bf2291750"), momento, momento, "085", "05463212", "Cooperativa Central de Crédito - Ailos" },
                    { Guid.Parse("f4a4f6a5-2c7a-5a45-923c-15bc7b5d410b"), momento, momento, "089", "62109566", "CREDISAN COOPERATIVA DE CRÉDITO" },
                    { Guid.Parse("f3f04589-cc45-5f70-9cbf-ada478a86b58"), momento, momento, "093", "07945233", "PÓLOCRED   SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA." },
                    { Guid.Parse("47a3abb0-f76c-5631-8de1-6608941fc261"), momento, momento, "094", "11758741", "Banco Finaxis S.A." },
                    { Guid.Parse("521e3b35-4199-5e41-acb8-fdd47be26cca"), momento, momento, "095", "11703662", "BANCO TRAVELEX S.A." },
                    { Guid.Parse("d99d5095-b1d7-5cbe-94c9-d643ce77ec6a"), momento, momento, "096", "00997185", "Banco B3 S.A." },
                    { Guid.Parse("797a7171-ba4a-5ab8-a4fe-56387799873e"), momento, momento, "097", "04632856", "CREDISIS - CENTRAL DE COOPERATIVAS DE CRÉDITO" },
                    { Guid.Parse("3761ce2c-1d54-55ae-8cea-204254af7760"), momento, momento, "099", "03046391", "UNIPRIME CENTRAL NACIONAL - CENTRAL NACIONAL DE COOPERATIVA DE CREDITO" },
                    { Guid.Parse("44033ae2-a801-5424-9e4a-6ffaba7dd5aa"), momento, momento, "100", "00806535", "Planner Corretora de Valores S.A." },
                    { Guid.Parse("463de341-53e1-5122-ae90-3aa83e2e7c69"), momento, momento, "101", "62287735", "WARREN RENA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("4afcdf91-ef6e-5790-9703-c9cb6d92abbd"), momento, momento, "102", "02332886", "XP INVESTIMENTOS CORRETORA DE CÂMBIO,TÍTULOS E VALORES MOBILIÁRIOS S/A" },
                    { Guid.Parse("0fdd5e7a-4cd6-53db-bfe2-68bf94670a25"), momento, momento, "104", "00360305", "CAIXA ECONOMICA FEDERAL" },
                    { Guid.Parse("d3d14a76-d56e-56fb-8981-7e69b0e09603"), momento, momento, "105", "07652226", "Lecca Crédito, Financiamento e Investimento S/A" },
                    { Guid.Parse("9d3e7b6e-fd65-588f-882f-3ca0aecca161"), momento, momento, "107", "15114366", "Banco Bocom BBM S.A." },
                    { Guid.Parse("76d643ba-fa85-5e3a-8694-a53f1430f961"), momento, momento, "111", "36113876", "OLIVEIRA TRUST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIARIOS S.A." },
                    { Guid.Parse("d866da3a-f8bf-53bc-9cee-5b89747e15ef"), momento, momento, "113", "61723847", "NEON CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("9dca006d-23df-536c-bd9c-1efab647f475"), momento, momento, "119", "13720915", "Banco Western Union do Brasil S.A." },
                    { Guid.Parse("ad2c4f7c-c5e0-5439-8073-b07deae118dd"), momento, momento, "120", "33603457", "BANCO RODOBENS S.A." },
                    { Guid.Parse("dbe5963b-0827-5392-b515-ca0163019db0"), momento, momento, "121", "10664513", "Banco Agibank S.A." },
                    { Guid.Parse("656aa886-edef-52ac-9d80-2f628489086c"), momento, momento, "122", "33147315", "Banco Bradesco BERJ S.A." },
                    { Guid.Parse("33e21c2a-6dff-5180-be7d-6d03ef673b85"), momento, momento, "124", "15357060", "Banco Woori Bank do Brasil S.A." },
                    { Guid.Parse("44c2d52b-3080-5919-b3e4-c7751c58b98f"), momento, momento, "125", "45246410", "BANCO GENIAL S.A." },
                    { Guid.Parse("5d65ce3b-45ff-594d-835f-06f21cbea066"), momento, momento, "126", "13220493", "BR Partners Banco de Investimento S.A." },
                    { Guid.Parse("5525ba7b-5aff-5511-b0b0-34912d4811ce"), momento, momento, "127", "09512542", "Codepe Corretora de Valores e Câmbio S.A." },
                    { Guid.Parse("09f4619a-bdca-5faf-b97b-a59e79157aa4"), momento, momento, "128", "19307785", "BRAZA BANK S.A. BANCO DE CÂMBIO" },
                    { Guid.Parse("284f86b6-06ec-5b9b-bf11-62881229090e"), momento, momento, "129", "18520834", "UBS BB BANCO DE INVESTIMENTO S.A." },
                    { Guid.Parse("271d36bb-93fb-5777-9d88-c26d08b440bd"), momento, momento, "130", "09313766", "CARUANA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("95162d41-7daa-5eea-845c-7ecff040a47f"), momento, momento, "131", "61747085", "TULLETT PREBON BRASIL CORRETORA DE VALORES E CÂMBIO LTDA" },
                    { Guid.Parse("d208ef63-c6b9-5325-aabe-fa84e40ae1e5"), momento, momento, "132", "17453575", "ICBC do Brasil Banco Múltiplo S.A." },
                    { Guid.Parse("2c187e16-fd9c-5ea0-9cd2-764c61d1f62e"), momento, momento, "133", "10398952", "CONFEDERAÇÃO NACIONAL DAS COOPERATIVAS CENTRAIS DE CRÉDITO E ECONOMIA FAMILIAR E SOLIDÁRIA - CRESOL CONFEDERAÇÃO" },
                    { Guid.Parse("e4f8d726-4973-566b-bd20-d55c594e6465"), momento, momento, "134", "33862244", "BGC LIQUIDEZ DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("b5fbbe33-135e-52c8-a9fe-54dc71a61614"), momento, momento, "136", "00315557", "COOPERATIVA CENTRAL DE CRÉDITO UNICRED DO BRASIL - UNICRED DO BRASIL" },
                    { Guid.Parse("a1854709-6733-569c-964e-49c81c1ebe61"), momento, momento, "138", "10853017", "GET MONEY SOCIEDADE CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("4a5274f9-6078-5ee2-9ff2-f29f7358c63f"), momento, momento, "139", "55230916", "Intesa Sanpaolo Brasil S.A. - Banco Múltiplo" },
                    { Guid.Parse("ef0267b2-7687-514a-8023-f801bf009034"), momento, momento, "140", "62169875", "NU INVESTIMENTOS S.A. - CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS" },
                    { Guid.Parse("82ba29cf-4845-5fe3-8877-21aef6b82a77"), momento, momento, "141", "09526594", "BANCO MASTER DE INVESTIMENTO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("e54eb8a0-98ab-52dc-8776-22304d7e33b9"), momento, momento, "142", "16944141", "Broker Brasil Corretora de Câmbio Ltda." },
                    { Guid.Parse("1abb3f31-919e-53a7-83e3-e77e101a582a"), momento, momento, "143", "02992317", "INTEX BANK BANCO DE CÂMBIO S.A." },
                    { Guid.Parse("8d277715-a052-5496-8bcc-5f3e880356e8"), momento, momento, "144", "13059145", "EBURY BANCO DE CÂMBIO S.A." },
                    { Guid.Parse("150da5ad-86eb-5a1d-81d0-4c755acba5dd"), momento, momento, "145", "50579044", "LEVYCAM - CORRETORA DE CAMBIO E VALORES LTDA." },
                    { Guid.Parse("03f9f0e5-9bea-59da-8c0a-d6bee64c51a2"), momento, momento, "146", "24074692", "GUITTA CORRETORA DE CAMBIO LTDA." },
                    { Guid.Parse("53c3fa85-41f7-5d72-9cc9-7388c38614e1"), momento, momento, "149", "15581638", "Facta Financeira S.A. - Crédito Financiamento e Investimento" },
                    { Guid.Parse("3b8f7097-dae9-5294-a177-f2dc5cddcb39"), momento, momento, "157", "09105360", "ICAP do Brasil Corretora de Títulos e Valores Mobiliários Ltda." },
                    { Guid.Parse("de860b8c-cf9d-5869-b385-972e6ca2bf32"), momento, momento, "159", "05442029", "Casa do Crédito S.A. Sociedade de Crédito ao Microempreendedor" },
                    { Guid.Parse("3bf3f69f-d27a-5bd4-a874-9d7c96920ba1"), momento, momento, "173", "13486793", "APEX GROUP DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("58ee7e10-85f8-5c10-a4ab-36df2671d11f"), momento, momento, "174", "43180355", "PEFISA S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("0f10f393-88b1-5aeb-a1e6-8fa88a9b46c1"), momento, momento, "180", "02685483", "CM CAPITAL MARKETS CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("7f02642b-1ad5-529c-9435-1f3bfaab2edd"), momento, momento, "183", "09210106", "SOCRED S.A. - SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE" },
                    { Guid.Parse("09b5dd15-54fa-535e-9340-f4dbe8e1c1ff"), momento, momento, "188", "33775974", "ATIVA INVESTIMENTOS S.A. CORRETORA DE TÍTULOS, CÂMBIO E VALORES" },
                    { Guid.Parse("3aa8ccf1-8c54-5855-b6c8-167ff30e5038"), momento, momento, "189", "07512441", "HS FINANCEIRA S/A CREDITO, FINANCIAMENTO E INVESTIMENTOS" },
                    { Guid.Parse("d497767a-8c5f-5081-8e8c-4dba86a6fb9f"), momento, momento, "190", "03973814", "SERVICOOP - COOPERATIVA DE CRÉDITO DOS SERVIDORES PÚBLICOS ESTADUAIS E MUNICIPAIS DO RIO GRANDE DO SUL" },
                    { Guid.Parse("f5af163a-d3b4-59ff-a535-02dfa4c7dc6c"), momento, momento, "191", "04257795", "Nova Futura Corretora de Títulos e Valores Mobiliários Ltda." },
                    { Guid.Parse("1d6ca4a6-59db-5fd6-9c8c-7b5103cae754"), momento, momento, "194", "20155248", "UNIDA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("0d6f91fb-c0fe-5cab-ad9a-a48cc2b18c90"), momento, momento, "195", "07799277", "VALOR S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("9fcdef8f-5387-5909-9a1a-551dbfc089d0"), momento, momento, "196", "32648370", "FAIR SOCIEDADE CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("6411269b-aee7-569c-b5e4-ca161e73a827"), momento, momento, "197", "16501555", "STONE INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("7d398b08-b793-54e7-9e61-1a6902a6c2d7"), momento, momento, "208", "30306294", "Banco BTG Pactual S.A." },
                    { Guid.Parse("e7e77b44-5c19-5b16-9c88-9dc2e4feef0c"), momento, momento, "212", "92894922", "Banco Original S.A." },
                    { Guid.Parse("f93465bd-2f7d-59cf-8c27-91d95ca4e739"), momento, momento, "213", "54403563", "Banco Arbi S.A." },
                    { Guid.Parse("950f7670-ad62-58c7-ac77-c469226a13fd"), momento, momento, "217", "91884981", "Banco John Deere S.A." },
                    { Guid.Parse("a823e837-d71b-52d3-b9ca-30bcc3c1507a"), momento, momento, "218", "71027866", "Banco BS2 S.A." },
                    { Guid.Parse("59efb75d-d204-5028-a80e-b34e44535eb3"), momento, momento, "222", "75647891", "BANCO CRÉDIT AGRICOLE BRASIL S.A." },
                    { Guid.Parse("7159aaeb-06ea-52f4-8045-128ee808bc78"), momento, momento, "224", "58616418", "Banco Fibra S.A." },
                    { Guid.Parse("4b1f505f-45de-593e-a280-ae04ef4fc7c9"), momento, momento, "233", "62421979", "BANCO BMG SOLUÇÕES FINANCEIRAS S.A." },
                    { Guid.Parse("36f8f128-1b80-5445-ba44-83390ea960b7"), momento, momento, "237", "60746948", "Banco Bradesco S.A." },
                    { Guid.Parse("9521aa76-8952-587f-adef-8a92de30f30e"), momento, momento, "241", "31597552", "BANCO CLASSICO S.A." },
                    { Guid.Parse("bd1e64b7-1423-5142-a57c-0a7086a28fcc"), momento, momento, "243", "33923798", "BANCO MASTER S/A - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("bff44f7b-37a5-5503-adf3-f23ffcf91548"), momento, momento, "246", "28195667", "Banco ABC Brasil S.A." },
                    { Guid.Parse("181e883a-a66e-5030-883c-a48258ad60d8"), momento, momento, "249", "61182408", "Banco Investcred Unibanco S.A." },
                    { Guid.Parse("11fa19ce-4036-5810-8879-59030d800c6c"), momento, momento, "250", "50585090", "BANCO BMG CONSIGNADO S.A." },
                    { Guid.Parse("a1e1ce3b-552a-5f18-94cb-a90cc2e12053"), momento, momento, "254", "14388334", "PARANÁ BANCO S.A." },
                    { Guid.Parse("4a457ee3-0a8f-5407-8b99-d017a0b724f2"), momento, momento, "259", "08609934", "MONEYCORP BANCO DE CÂMBIO S.A." },
                    { Guid.Parse("600677f8-2542-5495-a860-543507f670c3"), momento, momento, "260", "18236120", "NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("f838a680-b4c5-5487-bda6-f0521f22fc23"), momento, momento, "265", "33644196", "Banco Fator S.A." },
                    { Guid.Parse("51ac6567-18e9-5d41-bd91-d736153d5f8d"), momento, momento, "266", "33132044", "BANCO CEDULA S.A." },
                    { Guid.Parse("392218eb-91f4-52af-be39-a9137d22388c"), momento, momento, "268", "14511781", "BARI COMPANHIA HIPOTECÁRIA" },
                    { Guid.Parse("e57d7974-889e-5092-9ec0-acb5b080998b"), momento, momento, "269", "53518684", "BANCO HSBC S.A." },
                    { Guid.Parse("69499975-ff57-5c6b-9560-83bbae7f8949"), momento, momento, "271", "27842177", "BPY CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("fa5adf9e-22de-505c-9864-fde011f86045"), momento, momento, "272", "00250699", "AGK CORRETORA DE CAMBIO S.A." },
                    { Guid.Parse("adac56ee-74f4-5a2b-b945-269c4212d111"), momento, momento, "273", "08253539", "COOPERATIVA DE CREDITO SULCREDI AMPLEA" },
                    { Guid.Parse("e2ae9516-aab1-5d0b-9581-af730e5aa90f"), momento, momento, "274", "11581339", "BMP SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E A EMPRESA DE PEQUENO PORTE LTDA." },
                    { Guid.Parse("a66d6216-0ee2-532a-9862-a24afeb031b8"), momento, momento, "276", "11970623", "BANCO SENFF S.A." },
                    { Guid.Parse("974329aa-f50b-5866-b438-43be48922d42"), momento, momento, "280", "23862762", "WILL FINANCEIRA S.A. CRÉDITO, FINANCIAMENTO E INVESTIMENTO - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("a5fb12fe-7556-5cd9-8139-e5b75c2f90c9"), momento, momento, "281", "76461557", "Cooperativa de Crédito Rural Coopavel" },
                    { Guid.Parse("a488876f-d26d-5656-91af-376956e260c5"), momento, momento, "283", "89960090", "RB INVESTIMENTOS DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LIMITADA" },
                    { Guid.Parse("f4eb9a95-62a1-57a6-ba8d-d7303e68a960"), momento, momento, "288", "62237649", "CAROL DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LTDA." },
                    { Guid.Parse("5657f9d1-9743-506a-a579-6b4436211a2a"), momento, momento, "289", "94968518", "EFX CORRETORA DE CÂMBIO LTDA." },
                    { Guid.Parse("36225ed9-7007-5771-99d7-c317104014d5"), momento, momento, "290", "08561701", "PAGSEGURO INTERNET INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("a79da1d1-7474-539d-8dda-eb1cbde1e198"), momento, momento, "292", "28650236", "GALAPAGOS CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("54db1a27-fb88-59d0-92f0-4fa9f49d048c"), momento, momento, "293", "71590442", "Lastro RDV Distribuidora de Títulos e Valores Mobiliários Ltda." },
                    { Guid.Parse("a3bd6c5a-0435-56a4-bb86-36f55bb7a3a9"), momento, momento, "296", "04062902", "OZ SOCIEDADE CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("e00becc5-ea37-5039-b716-a5137d5fa1fd"), momento, momento, "298", "17772370", "VIPS CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("33c4e0cc-b411-5af3-9edf-5e9599243891"), momento, momento, "299", "04814563", "BANCO AFINZ S.A. - BANCO MÚLTIPLO" },
                    { Guid.Parse("cf023aa1-5bd0-5316-8b2b-8f70729b7342"), momento, momento, "300", "33042151", "Banco de la Nacion Argentina" },
                    { Guid.Parse("8543a242-a73e-5a24-b7e9-666cbb062580"), momento, momento, "301", "13370835", "DOCK INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("8da0ae23-45c3-5f86-b247-3c5af1aa0322"), momento, momento, "305", "40353377", "FOURTRADE CORRETORA DE CÂMBIO LTDA." },
                    { Guid.Parse("4b008611-2cd0-5a1b-a059-e2d0389be3bb"), momento, momento, "307", "03751794", "Terra Investimentos Distribuidora de Títulos e Valores Mobiliários Ltda." },
                    { Guid.Parse("fe59f3aa-2dc2-5f3c-96c7-a8b1dff37bfe"), momento, momento, "310", "22610500", "VORTX DISTRIBUIDORA DE TITULOS E VALORES MOBILIARIOS LTDA." },
                    { Guid.Parse("28de98f2-73f2-5085-b34f-e26a1f5a2778"), momento, momento, "312", "07693858", "HSCM - SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA." },
                    { Guid.Parse("f29dc806-15cb-50a2-bcfe-6a22a4656c7a"), momento, momento, "318", "61186680", "Banco BMG S.A." },
                    { Guid.Parse("84606dac-57b5-5c59-9b88-6891fc8564f0"), momento, momento, "319", "11495073", "OM DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("6b2121c6-8bc8-5813-8ad4-9cc7258e9510"), momento, momento, "320", "07450604", "BANK OF CHINA (BRASIL) BANCO MÚLTIPLO S/A" },
                    { Guid.Parse("5f4cdd33-f500-54ce-a4d1-42b22f3d58e7"), momento, momento, "321", "18188384", "CREFAZ SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E A EMPRESA DE PEQUENO PORTE S.A." },
                    { Guid.Parse("9fec0646-787c-55a5-82fe-7e52f9cb07fd"), momento, momento, "322", "01073966", "Cooperativa de Crédito Rural de Abelardo Luz - Sulcredi/Crediluz" },
                    { Guid.Parse("cd5c16dc-6858-57b1-bfe1-5c4fc146e4b8"), momento, momento, "323", "10573521", "MERCADO PAGO INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("a9e155ea-1883-55ed-a875-2a3d57459e7a"), momento, momento, "324", "21332862", "CARTOS SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("65f25932-8006-5631-b037-10e66511d3c8"), momento, momento, "326", "03311443", "MEUTUDO S.A - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("0a396f68-a0c7-5ac3-90d4-6e6f514e74ad"), momento, momento, "329", "32402502", "QI Sociedade de Crédito Direto S.A." },
                    { Guid.Parse("025e2367-980c-5d0d-8d61-7c6803a89230"), momento, momento, "330", "00556603", "BANCO BARI DE INVESTIMENTOS E FINANCIAMENTOS S.A." },
                    { Guid.Parse("efbc134f-e872-57a2-8c8f-2c208d02e062"), momento, momento, "331", "13673855", "OSLO CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A" },
                    { Guid.Parse("fdf53c33-877f-5629-867f-b1b1baf1bcfb"), momento, momento, "332", "13140088", "ACESSO SOLUÇÕES DE PAGAMENTO S.A. - INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("affc08b5-4af7-507d-b98b-943a0d9a7305"), momento, momento, "334", "15124464", "BANCO BESA S.A." },
                    { Guid.Parse("5a11b1ce-a31a-5711-93d4-c7cd6f8f7449"), momento, momento, "335", "27098060", "Banco Digio S.A." },
                    { Guid.Parse("7419f067-7d54-5b07-9cce-ea0e38f9e7e0"), momento, momento, "336", "31872495", "Banco C6 S.A." },
                    { Guid.Parse("c6800f23-ce67-54be-8d74-2b54167b0141"), momento, momento, "341", "60701190", "ITAÚ UNIBANCO S.A." },
                    { Guid.Parse("8ea029be-9b36-5010-aea8-a34001fa0e6b"), momento, momento, "342", "32997490", "Creditas Sociedade de Crédito Direto S.A." },
                    { Guid.Parse("ec1c409c-242a-57a2-acf3-f0843031ed90"), momento, momento, "348", "33264668", "Banco XP S.A." },
                    { Guid.Parse("7189712f-c8dd-5c89-8ca3-d9371a80f152"), momento, momento, "349", "27214112", "AL5 S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("1e5c47ba-e767-557d-bb77-6ddd5b0d79ae"), momento, momento, "350", "01330387", "COOPERATIVA DE CRÉDITO POPULAR DO BRASIL - CREHNOR" },
                    { Guid.Parse("2a5c9734-8125-5222-ae0b-a7c67e567a19"), momento, momento, "352", "29162769", "SANTANDER CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("adc539d0-7241-5dc8-9d96-9c3495dfff6f"), momento, momento, "355", "34335592", "ÓTIMO SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("5a2382a9-b9dc-5524-9961-c78e5cc2671c"), momento, momento, "358", "09464032", "MIDWAY S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("d488dfbf-9f33-55c1-b929-7934acdf2fe0"), momento, momento, "359", "05351887", "ZEMA CRÉDITO, FINANCIAMENTO E INVESTIMENTO S/A" },
                    { Guid.Parse("7d1c0604-ca6e-5979-98a4-3539f461d49a"), momento, momento, "360", "02276653", "TRINUS CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("532be589-ebed-55ad-b560-5a090c9ab245"), momento, momento, "362", "01027058", "CIELO S.A. - INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("0dda2af0-970c-5d48-8d7d-f960aca43f12"), momento, momento, "363", "62285390", "QI CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("9d3fbcc6-b8bb-5ec9-a601-f391042e1b03"), momento, momento, "364", "09089356", "EFÍ S.A. - INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("08895e05-09fa-5ba0-b630-f213a9347d9a"), momento, momento, "365", "68757681", "BINANCE BRASIL CORRETORA DE CÂMBIO E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("91a257cd-c2b7-55ba-b5fa-32700ba6736e"), momento, momento, "366", "61533584", "BANCO SOCIETE GENERALE BRASIL S.A." },
                    { Guid.Parse("b2d644fc-c5bd-53b5-9106-b9b9f901863d"), momento, momento, "368", "08357240", "Banco CSF S.A." },
                    { Guid.Parse("825ae6a7-4e5a-5e6c-935a-434b5e361c50"), momento, momento, "370", "61088183", "Banco Mizuho do Brasil S.A." },
                    { Guid.Parse("7e1a762b-0273-5efe-aa0c-9e2c4ba00198"), momento, momento, "373", "35977097", "UP.P SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A." },
                    { Guid.Parse("88168412-e253-57f3-afb1-6eee5567d43c"), momento, momento, "374", "27351731", "REALIZE SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("8cd6c52f-2f47-53a8-9252-32a7c74ed65f"), momento, momento, "376", "33172537", "BANCO J.P. MORGAN S.A." },
                    { Guid.Parse("b3219a2e-d962-53c8-939e-86241229956d"), momento, momento, "377", "17826860", "BMS SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("5bfe03c9-3371-51db-9476-c92056b4e8e4"), momento, momento, "378", "01852137", "BANCO BRASILEIRO DE CRÉDITO SOCIEDADE ANÔNIMA" },
                    { Guid.Parse("9aa4ea79-5fa1-55ad-a802-2ee46975f153"), momento, momento, "379", "01658426", "COOPERFORTE COOPERATIVA DE CRÉDITO E INVESTIMENTOS LTDA" },
                    { Guid.Parse("16fc9a14-f4b6-5f3d-b3f5-c4e00e467a23"), momento, momento, "380", "22896431", "PICPAY INSTITUIçãO DE PAGAMENTO S.A." },
                    { Guid.Parse("0cfe25af-6d41-5812-9bbc-8775af688a2f"), momento, momento, "381", "60814191", "BANCO MERCEDES-BENZ DO BRASIL S.A." },
                    { Guid.Parse("d044c68b-75a0-57c0-9ce2-4ec8e8bb0cce"), momento, momento, "382", "04307598", "FIDÚCIA SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LIMITADA." },
                    { Guid.Parse("1c8f04da-3bb6-5227-95d1-1adf704f09ff"), momento, momento, "383", "21018182", "EBANX INSTITUICAO DE PAGAMENTOS LTDA." },
                    { Guid.Parse("ece24763-2e82-52cb-9c54-b01a8ead4e1b"), momento, momento, "384", "11165756", "GLOBAL FINANÇAS SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA." },
                    { Guid.Parse("e39ebc4e-4c49-52c4-9d13-f82957e706e0"), momento, momento, "385", "03844699", "COOPERATIVA DE ECONOMIA E CREDITO MUTUO DOS TRABALHADORES PORTUARIOS DA GRANDE VITORIA - CREDESTIVA." },
                    { Guid.Parse("28d9d042-8c19-5cd1-a86c-421c9810d1f3"), momento, momento, "386", "30680829", "NU FINANCEIRA S.A. - Sociedade de Crédito, Financiamento e Investimento" },
                    { Guid.Parse("19b36e92-d0ff-5f54-9c0e-774b9ec69295"), momento, momento, "387", "03215790", "Banco Toyota do Brasil S.A." },
                    { Guid.Parse("ab46f0de-69f5-52ed-87f3-53211dca8158"), momento, momento, "389", "17184037", "Banco Mercantil do Brasil S.A." },
                    { Guid.Parse("5ce67c2e-a0b8-5339-af6c-1456244bf3c8"), momento, momento, "390", "59274605", "BANCO GM S.A." },
                    { Guid.Parse("7cbed170-7ea7-5e83-90f3-fcdafbfaa9dd"), momento, momento, "391", "08240446", "COOPERATIVA DE CREDITO RURAL DE IBIAM - SULCREDI/IBIAM" },
                    { Guid.Parse("641de49f-b835-57ab-87d1-956e2294f813"), momento, momento, "393", "59109165", "Banco Volkswagen S.A." },
                    { Guid.Parse("37805aa4-250d-5f9a-9cb0-7a1ce9bd2387"), momento, momento, "394", "07207996", "Banco Bradesco Financiamentos S.A." },
                    { Guid.Parse("2a8b3047-7186-5971-966e-e0448f2c546b"), momento, momento, "395", "08673569", "F.D'GOLD - DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("90dde301-1600-55c9-bd67-d6b8e76e08ff"), momento, momento, "396", "13884775", "MAGALUPAY INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("54a9a9c6-8f1f-5b76-9aa5-8a412e436b0c"), momento, momento, "397", "34088029", "LISTO SOCIEDADE DE CREDITO DIRETO S.A." },
                    { Guid.Parse("04587204-45e9-5f8f-9a54-faeed6ffba13"), momento, momento, "398", "31749596", "IDEAL CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("44c635ed-df0d-5845-8aa2-d950b054dcec"), momento, momento, "399", "01701201", "Kirton Bank S.A. - Banco Múltiplo" },
                    { Guid.Parse("52ddc37c-b4e2-5d52-bdda-983e63c4d69a"), momento, momento, "400", "05491616", "COOPERATIVA DE CRÉDITO, POUPANÇA E SERVIÇOS FINANCEIROS - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("4a772abe-162c-547b-8533-a2d5d9c3579b"), momento, momento, "401", "15111975", "IUGU INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("07265bd0-743f-5821-81fb-7093ed15bca5"), momento, momento, "402", "36947229", "COBUCCIO S/A - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTOS" },
                    { Guid.Parse("a33344e5-371c-536f-8649-b37b26a55d4c"), momento, momento, "403", "37880206", "CORA SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("ecc0fdcf-40bb-5927-bb55-c8da8ffcc57c"), momento, momento, "404", "37241230", "SUMUP SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("9b17f57e-cfc2-5055-bf18-6b10f1fcfb55"), momento, momento, "406", "37715993", "ACCREDITO - SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("6f08bc96-a4fc-5784-bf13-ce50e5a2d1e3"), momento, momento, "407", "00329598", "SEFER INVESTIMENTOS DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("8e704542-3f69-59bc-bb39-5ebcd923f449"), momento, momento, "408", "36586946", "BONUSPAGO SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("e25771d7-8dc5-5229-90a5-0d0b9e087653"), momento, momento, "410", "05684234", "PLANNER SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("d77db4ea-42b0-511e-81ce-be514b69ebe9"), momento, momento, "411", "05192316", "Via Certa Financiadora S.A. - Crédito, Financiamento e Investimentos" },
                    { Guid.Parse("bf3bacd4-fd1b-5afa-b84d-e0eb7198b619"), momento, momento, "412", "15173776", "SOCIAL BANK BANCO MÚLTIPLO S/A" },
                    { Guid.Parse("30d49e0a-636f-521c-a85f-3b82ede5d71d"), momento, momento, "413", "01858774", "BANCO BV S.A." },
                    { Guid.Parse("a0d3176a-4d1a-5546-a57c-5c38a9c6e565"), momento, momento, "414", "37526080", "LEND SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("1d583d7b-be63-538d-91a5-c56818c64707"), momento, momento, "415", "17157777", "BANCO NACIONAL S.A." },
                    { Guid.Parse("f52de56b-bf4a-5d0d-bdd2-f32e89491abb"), momento, momento, "416", "19324634", "LAMARA SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("fcaf518b-e8b2-518f-a326-662f78c4756d"), momento, momento, "418", "37414009", "ZIPDIN SOLUÇÕES DIGITAIS SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("0dfbfc88-8ebd-591f-bf4c-4111ad10fd02"), momento, momento, "419", "38129006", "NUMBRS SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("26f3d761-6a87-57c0-bae8-39fe2f3651b7"), momento, momento, "421", "39343350", "LAR COOPERATIVA DE CRÉDITO - LAR CREDI" },
                    { Guid.Parse("63e9b93c-3d3e-5274-aa1f-c16408069762"), momento, momento, "422", "58160789", "Banco Safra S.A." },
                    { Guid.Parse("4212ceea-71dd-5c02-8cff-d9f3783a2d57"), momento, momento, "423", "00460065", "COLUNA S/A DISTRIBUIDORA DE TITULOS E VALORES MOBILIÁRIOS" },
                    { Guid.Parse("cfe33718-1677-54e3-8657-b1de878f13eb"), momento, momento, "425", "03881423", "SOCINAL S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("224d015a-dfb1-5a60-bb67-2bf05fee4cea"), momento, momento, "426", "11285104", "NEON FINANCEIRA - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A" },
                    { Guid.Parse("112501ea-233e-5417-bfab-cdde45281cc4"), momento, momento, "427", "27302181", "COOPERATIVA DE CRÉDITO DOS SERVIDORES DA UNIVERSIDADE FEDERAL DO ESPIRITO SANTO" },
                    { Guid.Parse("ed15d17c-b034-575f-b0de-e94c19b5a1f1"), momento, momento, "428", "39664698", "CREDSYSTEM SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("eb2993c1-3efc-5089-9893-e8e40efb0c06"), momento, momento, "430", "00204963", "COOPERATIVA DE CREDITO RURAL SEARA - CREDISEARA" },
                    { Guid.Parse("669a6de3-2551-5ef4-a935-580dd2208db5"), momento, momento, "433", "44077014", "BR-CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("5d6098b9-1f12-500e-9eaf-ce2526cf6847"), momento, momento, "435", "38224857", "DELFINANCE SOCIEDADE DE CREDITO DIRETO S.A." },
                    { Guid.Parse("f8e99d2f-8993-5e2b-8453-2ea077c9f47f"), momento, momento, "438", "67030395", "TRUSTEE DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("03926a37-d8a4-5b04-a0ff-822da289aa0b"), momento, momento, "439", "16695922", "ID CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("283c11b5-e8a8-54fa-924e-6e63e82c0de5"), momento, momento, "440", "82096447", "CREDI&GENTE - COOPERATIVA DE CRÉDITO E INVESTIMENTOS" },
                    { Guid.Parse("4cd3a11f-c9a0-5d27-91e6-353eb6d43320"), momento, momento, "443", "39416705", "OCTA SOCIEDADE DE CRÉDITO DIRETO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("436eb2ff-3f4a-55ab-9053-4904205eed1a"), momento, momento, "444", "40654622", "TRINUS SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("9a84fc63-881e-5b27-b838-bcf3724d0f40"), momento, momento, "445", "35551187", "PLANTAE S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("e319b430-e9f8-5a75-aef6-cb9505ba66f2"), momento, momento, "447", "12392983", "MIRAE ASSET (BRASIL) CORRETORA DE CÂMBIO, TÍTULOS  E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("61234c37-ff74-5da1-a567-6c4df50c5749"), momento, momento, "448", "39669186", "HEMERA DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("cc850f51-035e-50d9-a5f5-502f28ce440a"), momento, momento, "449", "37555231", "DM SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("5da9c0a0-e6ad-5d40-a61a-dacbb26edeff"), momento, momento, "450", "13203354", "FITS INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("658c5110-1580-544f-a1f8-4bbfb4277f1b"), momento, momento, "451", "40475846", "J17 - SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("4460b334-b879-5be9-8be6-4741df527dda"), momento, momento, "452", "39676772", "CREDIFIT SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("b7987904-54bd-53cb-922c-a5b481c2c41e"), momento, momento, "454", "41592532", "MÉRITO DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("b6aff6e4-57d0-5a58-9be4-8f5085840d11"), momento, momento, "456", "60498557", "Banco MUFG Brasil S.A." },
                    { Guid.Parse("b38bb045-2f49-52ce-bdc8-92d53c5a9339"), momento, momento, "457", "39587424", "UY3 SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("6bb8893e-8945-5d6e-acce-4d7ef971d839"), momento, momento, "458", "07253654", "HEDGE INVESTMENTS DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("586d8fe8-e5f5-50f4-91a2-36c3fd815a2a"), momento, momento, "460", "42047025", "UNAVANTI SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("8523b7e0-d6a3-55c6-b48b-00c5dc848850"), momento, momento, "461", "19540550", "ASAAS GESTÃO FINANCEIRA INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("8c255cba-025e-590e-9361-ceecc0a34132"), momento, momento, "462", "39908427", "STARK SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("71ad60b4-999f-5a70-af7b-131f2470cbcd"), momento, momento, "463", "40434681", "AZUMI DISTRIBUIDORA DE TíTULOS E VALORES MOBILIáRIOS LTDA." },
                    { Guid.Parse("b5dadd26-7d3d-52fd-a05c-c5b47c7813d1"), momento, momento, "464", "60518222", "Banco Sumitomo Mitsui Brasileiro S.A." },
                    { Guid.Parse("06fc85ab-9a41-5bed-ab1e-4f875d254aa1"), momento, momento, "465", "40083667", "CAPITAL CONSIG SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("4eb29a9c-102d-5e0e-91b8-d13421afe0dd"), momento, momento, "467", "33886862", "MASTER S/A CORRETORA DE CÂMBIO, TÍTULOS E VALORES MOBILIÁRIOS - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("c348ed91-3247-5618-854a-233dcd7aff66"), momento, momento, "468", "04862600", "PORTOSEG S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("de4d1199-cb49-5daf-a4aa-0bf421db8788"), momento, momento, "469", "07138049", "PICPAY INVEST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("7ad94297-cbc4-5167-b08a-e873d393b477"), momento, momento, "470", "18394228", "CDC SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("6b910816-ffe7-5477-955c-4ec545c95cd6"), momento, momento, "473", "33466988", "Banco Caixa Geral - Brasil S.A." },
                    { Guid.Parse("2949b230-957b-59d4-b79c-3cf5ba6b9c00"), momento, momento, "475", "10371492", "Banco Yamaha Motor do Brasil S.A." },
                    { Guid.Parse("6a1259ad-866a-5c74-9db4-c03386cdb53e"), momento, momento, "476", "45860531", "IDEA MAKER INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("96df981a-017c-5c4b-9a76-7a559fde4054"), momento, momento, "477", "33042953", "Citibank N.A." },
                    { Guid.Parse("d02940e0-4003-59ee-b51c-05e1a13d3593"), momento, momento, "478", "11760553", "GAZINCRED S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("cb56cd4b-eb28-55c3-ba2a-16ab0d4b917b"), momento, momento, "479", "60394079", "Banco ItauBank S.A." },
                    { Guid.Parse("32eb66e8-a036-5565-b0ef-3f58d5511f4f"), momento, momento, "481", "43599047", "SUPERLÓGICA SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("1a34bbc5-c31c-5197-8b2e-33ef606d4bfa"), momento, momento, "482", "42259084", "ARTTA SOCIEDADE DE CRÉDITO DIRETO S.A" },
                    { Guid.Parse("13d1a9f8-651a-5432-b04e-94f5680e85a8"), momento, momento, "484", "36864992", "APEX DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("9631a564-6114-5e31-8b5a-c32446548d53"), momento, momento, "487", "62331228", "DEUTSCHE BANK S.A. - BANCO ALEMAO" },
                    { Guid.Parse("d3419417-c788-56bc-a4bf-1b81ffb6c4d1"), momento, momento, "488", "46518205", "JPMorgan Chase Bank, National Association" },
                    { Guid.Parse("f4d6a42e-a4cc-5e3d-828b-f17c12878eb9"), momento, momento, "495", "44189447", "Banco de La Provincia de Buenos Aires" },
                    { Guid.Parse("9f39908f-a209-5fae-b5a5-c6539702ab18"), momento, momento, "496", "45283173", "BBVA BRASIL BANCO DE INVESTIMENTO S.A." },
                    { Guid.Parse("61a35206-d196-52bf-b66d-68622a8a34f9"), momento, momento, "505", "32062580", "BANCO UBS (BRASIL) S.A." },
                    { Guid.Parse("02e9aea7-e15a-5093-9ab5-0e8def329b0f"), momento, momento, "506", "42066258", "RJI CORRETORA DE TITULOS E VALORES MOBILIARIOS LTDA" },
                    { Guid.Parse("ea2f4535-c62d-564a-92f1-738ebf4b4198"), momento, momento, "507", "37229413", "SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO EFÍ S.A." },
                    { Guid.Parse("ea017575-ec37-5ff3-bb24-5cbf386e1a98"), momento, momento, "508", "61384004", "AVENUE SECURITIES BANCO DE INVESTIMENTO S.A." },
                    { Guid.Parse("9c8e2e94-f185-5864-b1b7-c686744fe184"), momento, momento, "509", "13935893", "CELCOIN INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("d13dbfb8-d655-5b69-b68b-066ed8d33d56"), momento, momento, "510", "39738065", "FFCRED SOCIEDADE DE CRÉDITO DIRETO S.A.." },
                    { Guid.Parse("50e8b7ca-cafd-58fb-a213-57dfa666820d"), momento, momento, "511", "44683140", "MAGNUM SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("b1240902-edcc-5fb9-8c40-0e4bc694dd75"), momento, momento, "512", "36266751", "FINVEST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("d81a01a6-0653-5a74-8cc8-d1cd41310702"), momento, momento, "513", "44728700", "ATF SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("6ecfe700-7f22-5f1e-b686-869239318152"), momento, momento, "514", "73302408", "EXIM SOCIEDADE CORRETORA DE CÂMBIO LTDA" },
                    { Guid.Parse("2faad7b8-b7c0-5e9d-853e-306f68bfa53c"), momento, momento, "516", "36583700", "PLACARPAY S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("c75f94fb-f943-508e-af16-244f2c73af8a"), momento, momento, "517", "03816413", "PAGUEVELOZ INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("47574bf9-48d1-526c-af3a-5251cb700ca3"), momento, momento, "518", "37679449", "MERCADO CRÉDITO SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("ac911ec1-3864-5bdf-b3e9-481af2c5e884"), momento, momento, "519", "40768766", "LIONS TRUST DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("1134e1d8-9b20-5152-8368-722d2a864878"), momento, momento, "520", "44705774", "SOMAPAY SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("33685abd-2dd9-59fd-97bc-8ccabfcec7d8"), momento, momento, "521", "44019481", "PEAK SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A." },
                    { Guid.Parse("cda2376e-0e99-5205-95e0-45af30789d62"), momento, momento, "522", "47593544", "RED SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("7d06e76e-5d8b-560e-8dc5-438352cc5d5b"), momento, momento, "523", "44292580", "HR DIGITAL - SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("47dd4368-f618-518c-abfa-c3cd3c25a647"), momento, momento, "524", "45854066", "WNT CAPITAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("31ba2c1d-1dda-59b3-b5db-6d1a2136b827"), momento, momento, "526", "46026562", "MONETARIE SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("be1f3bae-6339-5be1-a5dd-2a836a3d069e"), momento, momento, "527", "44478623", "ATICCA - SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("3a760371-06be-501c-a7fe-fb81920fa665"), momento, momento, "528", "34829992", "CBSF DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A.- EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("5030a034-9243-5ecd-934a-5fc3c51f04be"), momento, momento, "529", "17079937", "PINBANK BRASIL INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("58288cac-9855-5c75-bc95-4dddebea2927"), momento, momento, "530", "47873449", "SER FINANCE SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("c16f8b23-9139-5ff3-b6cf-2670ca45c9c0"), momento, momento, "531", "34337707", "BMP SOCIEDADE DE CRÉDITO DIRETO S.A" },
                    { Guid.Parse("36308ccb-26d0-56ea-9ef0-062c20010159"), momento, momento, "532", "45745537", "FUTURO SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("b63ee4bf-572d-5049-9af0-949af9544928"), momento, momento, "533", "22575466", "SRM BANK INSTITUIÇÃO DE PAGAMENTO S/A" },
                    { Guid.Parse("3c6ac195-bfdf-54bf-8f5e-3e37d5f7158f"), momento, momento, "534", "00714671", "EWALLY INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("d09f00f6-1b22-5941-a62f-4aef69f6d20e"), momento, momento, "535", "39519944", "OPEA SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("20685da1-a03d-5ac8-8067-f3ecca9e0c39"), momento, momento, "536", "20855875", "NEON PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("5c6122a2-28c7-590f-8dbf-603dd4d0e969"), momento, momento, "537", "45756448", "SELECT CREDIT SOCIEDADE DE CRÉDITO AO MICROEMPREENDEDOR E À EMPRESA DE PEQUENO PORTE LTDA." },
                    { Guid.Parse("f7735bc0-e7f1-5436-9af3-6d9c4395b300"), momento, momento, "538", "20251847", "SUDACRED SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("58bb1c32-ad91-5dae-b4cb-1fd830c84eb2"), momento, momento, "539", "00122327", "SANTINVEST S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTOS" },
                    { Guid.Parse("5f4056da-bb76-5d37-bafd-787bc5b44e3a"), momento, momento, "540", "04849745", "HBI SOCIEDADE DE CRÉDITO DIRETO S/A." },
                    { Guid.Parse("edcf377b-8e4f-5abe-a3d4-0455ae1fccd5"), momento, momento, "541", "00954288", "FUNDO GARANTIDOR DE CREDITOS - FGC" },
                    { Guid.Parse("38ad9af1-bc13-5447-b434-b999634090b6"), momento, momento, "542", "18189547", "CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVICOS LTDA" },
                    { Guid.Parse("45949918-0e3d-57ce-9f97-bedebf21bf32"), momento, momento, "543", "92825397", "COOPERATIVA DE ECONOMIA E CRÉDITO MÚTUO DOS ELETRICITÁRIOS E DOS TRABALHADORES DAS EMPRESAS DO SETOR DE ENERGIA - COOPCRECE" },
                    { Guid.Parse("1ec47db9-44e2-5ff0-8f35-a706dacba14b"), momento, momento, "544", "38593706", "MULTICRED SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("fd1c50a4-9fe9-5f06-914f-f18e8e797f9e"), momento, momento, "546", "30980539", "OKTO INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("9cdc3aa3-849b-5451-8134-11ea01510e2c"), momento, momento, "547", "45331622", "BNK DIGITAL SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("0647d030-db23-58db-9117-7266ab02a0f1"), momento, momento, "548", "06249129", "RPW S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("37dd0be0-c800-54f0-bcde-8c63536bcba4"), momento, momento, "550", "32074986", "BEETELLER INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("da9b2dcd-7bb3-5c9e-81e0-5a53040486fe"), momento, momento, "551", "48967968", "VERT DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("a3c64685-48d6-5ea1-8ae7-29399d731529"), momento, momento, "552", "32192325", "UZZIPAY INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("268b8394-053f-5d41-8bec-500274a21ed7"), momento, momento, "553", "48707451", "PERCAPITAL SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("69f50a8e-6e3f-5066-9a6e-e08b1c43071e"), momento, momento, "554", "28811341", "BANCO STONEX S.A." },
                    { Guid.Parse("6e76bf89-175f-507f-9bc6-6d0ef579cace"), momento, momento, "555", "02682287", "PAN FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTOS" },
                    { Guid.Parse("05143845-8442-5890-8dfe-5fbe296a643d"), momento, momento, "556", "40333582", "SAYGO SOCIEDADE CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("80d10f3d-5be8-5003-8012-7c1eb0a4bbb1"), momento, momento, "557", "30944783", "PAGPRIME INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("e8df5d26-6aac-5f7b-a3c8-e2e7d3474bcc"), momento, momento, "559", "49288113", "KANASTRA FINANCEIRA S.A, CREDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("5e0532d3-75ad-5921-a8d6-08fdbf911139"), momento, momento, "560", "21995256", "MAG INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("bede7d34-4578-5b0a-bd50-8361bacaa7d1"), momento, momento, "561", "20757199", "PAY4FUN INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("368e8764-0686-556f-89be-138ea7537f48"), momento, momento, "562", "18684408", "AZIMUT BRASIL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("898c7574-7b5b-5e37-a810-8f97d9c0a736"), momento, momento, "563", "40276692", "PROTEGE CASH INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("89e4f4a8-430e-5881-ab91-e9f273761770"), momento, momento, "564", "63019146", "ANKOR CAPITAL - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S/A" },
                    { Guid.Parse("95968683-d977-50f1-b206-cc8ad5acb1ef"), momento, momento, "565", "74014747", "ÁGORA CORRETORA DE TITULOS E VALORES MOBILIARIOS S.A." },
                    { Guid.Parse("469d0529-3d2b-516b-b08c-a88515c72067"), momento, momento, "566", "23114447", "FLAGSHIP INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("b79fa44a-8866-5214-afd1-c334a8a4059c"), momento, momento, "567", "33040601", "MERCANTIL FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO." },
                    { Guid.Parse("e04f434a-f99d-5fdb-a446-34d0a1ab807a"), momento, momento, "569", "12473687", "CONTA PRONTA INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("72f99478-9a87-5133-a7b4-2d789fe24459"), momento, momento, "571", "50489148", "MONTE BRAVO CORRETORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("2deeecb5-ff5b-5055-8007-909959d1a9f0"), momento, momento, "572", "51414521", "ALL IN CRED SOCIEDADE DE CREDITO DIRETO S.A." },
                    { Guid.Parse("bf6e4016-0189-5dac-a5cb-7f6af1eed573"), momento, momento, "573", "18282093", "OXY COMPANHIA HIPOTECÁRIA" },
                    { Guid.Parse("75e8e361-5cea-5f31-8849-eec41144bbec"), momento, momento, "574", "48756121", "A55 SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("1c272bff-cc7c-58ea-aec4-e365b1881512"), momento, momento, "575", "48584954", "DGBK CREDIT S.A. - SOCIEDADE DE CRÉDITO DIRETO." },
                    { Guid.Parse("6b78a616-d327-553f-a74b-710a04a0a585"), momento, momento, "576", "11351086", "MERCADO BITCOIN INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("eff2e7fe-b131-569a-aa33-11862b3b7353"), momento, momento, "577", "10663610", "DESENVOLVE SP - AGÊNCIA DE FOMENTO DO ESTADO DE SÃO PAULO S.A." },
                    { Guid.Parse("ef08c070-720f-5781-9daa-d30192d14f69"), momento, momento, "579", "49555647", "QUADRA SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("597ac1da-20be-544e-8bd5-7c69a775cf8e"), momento, momento, "585", "50946592", "SETHI SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("92af2504-c670-5d7d-ac15-8ab596728fc7"), momento, momento, "586", "35810871", "Z1 INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("e38eb699-02bf-5d1f-9bb7-c16256068164"), momento, momento, "587", "37678915", "FIDD DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("1455fcba-79cd-5bd7-ad83-a0f9d37ad391"), momento, momento, "588", "20308187", "AVANCARD PROVER INSTITUIÇÃO DE PAGAMENTO LTDA" },
                    { Guid.Parse("a2e6cb99-7930-5eca-b741-a437fd228879"), momento, momento, "589", "51212088", "G5 SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("b61a7adb-bb5c-5bf3-ba5d-3aa08c5f2e1b"), momento, momento, "590", "40473435", "REPASSES FINANCEIROS E SOLUCOES TECNOLOGICAS INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("206da1c0-729c-5624-afa8-1d6cd4bb3ff1"), momento, momento, "591", "02671743", "BANVOX DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("562db096-3ad8-5a61-82c1-0906024b2fe9"), momento, momento, "592", "45548763", "INSTITUIÇÃO DE PAGAMENTOS MAPS LTDA." },
                    { Guid.Parse("cb31bb12-a399-51ac-aa6b-455bf1c41349"), momento, momento, "593", "27084098", "TRANSFEERA INSTITUIÇÃO DE PAGAMENTO S.A" },
                    { Guid.Parse("fe3aaae2-ed3b-5d79-96e8-c640de736427"), momento, momento, "594", "48703388", "ASA SOCIEDADE DE CRÉDITO FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("929ef9a6-9c9c-551f-948b-44d270e89020"), momento, momento, "595", "19468242", "IFOOD PAGO INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("ecf4ccd2-e4e3-50fc-9cb1-c2a5ca232f38"), momento, momento, "596", "39696395", "CACTVS INSTITUICAO DE PAGAMENTO S.A" },
                    { Guid.Parse("2aa64a3a-b6c4-5daf-abe5-ba5e4bdcecf1"), momento, momento, "597", "34747388", "ISSUER INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("2b803c91-4b3e-514e-878e-ade305bb68c9"), momento, momento, "598", "50626276", "KONECT SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("b6eeb0b2-776a-55e3-bcab-b1c6e1713819"), momento, momento, "599", "36321990", "AGORACRED S/A SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("75250e44-4dd4-529a-a279-fd7e567eed62"), momento, momento, "600", "59118133", "Banco Luso Brasileiro S.A." },
                    { Guid.Parse("1fa2d980-ae0a-5157-8c3d-60279b8a4bdf"), momento, momento, "604", "31895683", "Banco Industrial do Brasil S.A." },
                    { Guid.Parse("7ff67aa4-bb8a-5974-a4a7-7f405019b5da"), momento, momento, "610", "78626983", "Banco VR S.A." },
                    { Guid.Parse("31559c49-655b-535a-872d-0cc58f7537f2"), momento, momento, "611", "61820817", "Banco Paulista S.A." },
                    { Guid.Parse("f2aac1d8-7526-5885-8190-b9730dc9836b"), momento, momento, "612", "31880826", "Banco Guanabara S.A." },
                    { Guid.Parse("cbf1c876-1483-5a16-a27d-6eaff6e104f6"), momento, momento, "613", "60850229", "Omni Banco S.A." },
                    { Guid.Parse("e975dd96-5def-5ffb-bd85-f4f431b1fb0c"), momento, momento, "614", "52440987", "SANTS SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("5c8b7332-7d7d-5f8f-917a-c02f8a5e9fab"), momento, momento, "615", "37470405", "SMART SOLUTIONS GROUP INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("37868441-07ff-5c27-9e53-7898ec097cdd"), momento, momento, "619", "49931906", "TRIO INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("ef659d89-ce6b-5b36-8c7f-8130f25d6c3d"), momento, momento, "620", "51342763", "REVOLUT SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("e4ea563b-0802-5d7a-862f-fad70aa2c7a6"), momento, momento, "623", "59285411", "Banco Pan S.A." },
                    { Guid.Parse("f86a80a2-d5ec-5b0f-beda-3ef53c67fec4"), momento, momento, "626", "61348538", "BANCO C6 CONSIGNADO S.A." },
                    { Guid.Parse("51e8ece8-b22f-5093-90a6-cba04511560d"), momento, momento, "630", "58497702", "BANCO LETSBANK S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("6d0189f3-fb05-5382-97e2-07a03fb93754"), momento, momento, "632", "52586293", "Z-ON SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("63d9205f-366e-5660-a977-21104698c8c3"), momento, momento, "633", "68900810", "Banco Rendimento S.A." },
                    { Guid.Parse("dd116a14-98ec-5d7b-81bf-efb6251f9594"), momento, momento, "634", "17351180", "BANCO TRIANGULO S.A." },
                    { Guid.Parse("0923d940-b866-55fe-bcfb-eee019a96fe0"), momento, momento, "636", "40112555", "GIRO - SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("ee4c1b06-0c9e-54d0-b64f-d3ca269f009e"), momento, momento, "637", "60889128", "BANCO SOFISA S.A." },
                    { Guid.Parse("e9b84ef6-38ac-539b-ad87-c66a9982fd3b"), momento, momento, "643", "62144175", "Banco Pine S.A." },
                    { Guid.Parse("6f0adf24-ac2a-55fa-8cb3-223ec9d55c90"), momento, momento, "644", "54647259", "321 SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("757ec58d-b332-5d8b-9e70-794f5deb8eda"), momento, momento, "646", "91669747", "DM SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A" },
                    { Guid.Parse("49c9d8f4-9b96-5779-9e2c-7825b9b56c4f"), momento, momento, "651", "25104230", "PAGARE INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("fb97ce8b-2807-568f-9ce1-accab1cba6dc"), momento, momento, "653", "61024352", "BANCO PLENO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("044a4ae8-4e0c-5f16-8a33-fce98e65f611"), momento, momento, "654", "92874270", "BANCO DIGIMAIS S.A." },
                    { Guid.Parse("a937e797-85cd-5165-8113-667f37029546"), momento, momento, "655", "59588111", "Banco Votorantim S.A." },
                    { Guid.Parse("eb93c109-4621-57bc-9ad6-c191dbcc9bef"), momento, momento, "659", "35210410", "ONEKEY PAYMENTS INSTITUICAO DE PAGAMENTO SA" },
                    { Guid.Parse("341a2221-f457-542d-920e-135aeddd34ed"), momento, momento, "660", "34471744", "PAGME INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("068edc51-148f-5318-ab31-88b356f8344e"), momento, momento, "661", "55428859", "FREEX SOCIEDADE CORRETORA DE CÂMBIO S.A." },
                    { Guid.Parse("091168bf-698f-5a62-9469-2e24548e7f9c"), momento, momento, "662", "32708748", "WE PAY OUT INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("b879eb76-1dc3-5b65-bebf-fcef4e5bbfab"), momento, momento, "663", "44782130", "ACTUAL DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS S.A." },
                    { Guid.Parse("94251fc7-4fea-583f-ac73-23a46b52da3a"), momento, momento, "665", "20018183", "STARK BANK S.A. - INSTITUICAO DE PAGAMENTO" },
                    { Guid.Parse("cd1ecc13-6e94-5ca6-977e-aececef6b319"), momento, momento, "668", "48632754", "CELCOIN SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("7d8d7c6d-121e-5813-8047-8176739ea507"), momento, momento, "669", "47133056", "TRANSFERO INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("00b94f30-c83a-57b7-b73e-293d06120e0b"), momento, momento, "670", "11491029", "BSN PAGAMENTOS INSTITUIÇÃO DE PAGAMENTO LTDA" },
                    { Guid.Parse("1b9d5f09-fc72-5479-9c65-065773febe3e"), momento, momento, "671", "26264220", "ZERO INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("a6de308c-c9a8-5c2c-a57a-7ad2f2ed160c"), momento, momento, "672", "53505601", "STONE SOCIEDADE DE CREDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("915b3e39-e694-530b-b219-a6aa3a563103"), momento, momento, "673", "08482873", "COOPERATIVA DE CRÉDITO RURAL DO AGRESTE ALAGOANO - COOPERAGRE" },
                    { Guid.Parse("4c883876-8f69-5279-a00c-15a9838436d8"), momento, momento, "674", "27970567", "HINOVA PAY INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("f26868ed-c0ce-53cd-a3f8-e8f55ea441b3"), momento, momento, "675", "30723871", "CASAS BAHIA PAY INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("3439106a-c2d6-56a9-8721-95e57896370e"), momento, momento, "676", "35479592", "DUFRIO FINANCEIRA, CRÉDITO, FINANCIAMENTO E INVESTIMENTOS S.A." },
                    { Guid.Parse("5cde9606-3b37-5674-8d51-259a0a7ef4ae"), momento, momento, "677", "33630661", "GOWD INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("dee263d0-1ca8-5078-aa59-e672a6e4d51c"), momento, momento, "678", "45716916", "FIDEM SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("44f3ba17-2f23-5d66-8459-f30480135310"), momento, momento, "679", "36690516", "PAY INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("993a72a2-b1a8-5601-8071-3bf432639bbd"), momento, momento, "680", "55823094", "DELTA GLOBAL SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("b6026af6-14bf-5c86-83f6-d8edcff5a326"), momento, momento, "681", "50871921", "MT INSTITUICAO DE PAGAMENTO SA" },
                    { Guid.Parse("7e4a7d00-fa4f-5af1-8418-2b5b2f192569"), momento, momento, "682", "46505612", "MONERY INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("3a540a2e-9925-5347-aaed-e493f7197edb"), momento, momento, "683", "30507541", "BRASIL CASH INSTITUICAO DE PAGAMENTO S.A" },
                    { Guid.Parse("2de6858d-83bc-5bc7-b2d8-a1c856e42d55"), momento, momento, "684", "56392166", "HARMOS S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("7133b96f-e01d-5429-a0d9-30683008ff24"), momento, momento, "685", "26615279", "TYCOON TECHNOLOGY INSTITUICAO DE PAGAMENTO S.A" },
                    { Guid.Parse("ce58189c-af22-5813-8919-acf0c5a51252"), momento, momento, "686", "12481100", "BIZ INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("c1047b21-2246-56be-924b-8673cc54c484"), momento, momento, "687", "35340796", "INCO SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A." },
                    { Guid.Parse("541e887c-a13d-52f5-809f-22558ec85720"), momento, momento, "688", "43978697", "KIKAI SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("fcf87b11-e941-5fa4-bd8f-2c686b64b155"), momento, momento, "690", "16814330", "BK INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("cf5c6020-ac4e-538d-b33b-e7ff0b6269d4"), momento, momento, "692", "56198117", "ZYDI SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("4139f356-3662-51c7-9a5f-8e5cafbd6265"), momento, momento, "693", "32820711", "EFEX INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("f5142511-5794-5e15-8036-bc198b4cf0f5"), momento, momento, "694", "54811417", "WOOVI INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("ae052b7a-7366-59fe-a747-0629b54687fb"), momento, momento, "695", "35523352", "BEES INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("a1d80135-71cc-50c4-be30-106ba374356c"), momento, momento, "696", "50032584", "LOAN BRASIL SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("ea7465f9-9bb2-539c-8e9d-ee348c1313d3"), momento, momento, "697", "45056494", "JM CORRETORA DE CÂMBIO LTDA." },
                    { Guid.Parse("775e2be3-ffc6-5ab0-99f9-3458a7575b5c"), momento, momento, "698", "58367961", "BIT SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("325cd601-ad70-5ba6-bc4e-b8b8d8350814"), momento, momento, "699", "59396084", "BFC SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("ff2db1a0-22fa-5b07-82ff-a434528bb069"), momento, momento, "700", "53822116", "MW INSTITUICAO DE PAGAMENTO LTDA - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("835c6290-d806-5387-8dc9-65ce474613c1"), momento, momento, "701", "51118615", "INTEGRAÇÃO DE CRÉDITO E COBRANÇA SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("08a73f26-756c-5a0a-ba10-1667bc504cea"), momento, momento, "703", "10440482", "GETNET ADQUIRÊNCIA E SERVIÇOS PARA MEIOS DE PAGAMENTO S.A. INSTITUIÇÃO DE PAGAMENTO" },
                    { Guid.Parse("a5c89ffe-689d-567a-ba61-4aee1cc7f6e4"), momento, momento, "704", "44663846", "FESTOR INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("365ff688-22fb-5ce7-98b6-304cf9cdc66d"), momento, momento, "707", "62232889", "Banco Daycoval S.A." },
                    { Guid.Parse("11ada4c0-5136-5703-b37e-fbaa0477bf61"), momento, momento, "708", "33588252", "BANCO INDUSCRED DE INVESTIMENTO S.A." },
                    { Guid.Parse("139cf331-19dd-52bf-9ff4-bc15aab54ae5"), momento, momento, "712", "78632767", "OURIBANK S.A. BANCO MÚLTIPLO" },
                    { Guid.Parse("9d1adcc3-6b1a-528f-b825-801cec7497ae"), momento, momento, "714", "00411939", "FINAMAX S.A. - CREDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("6a247562-3e4d-5585-bf1f-1527e3ee36e1"), momento, momento, "719", "33884941", "BANCO MASTER MÚLTIPLO S.A. - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("56c0bbb2-649f-5555-a3d5-176057e825ab"), momento, momento, "741", "00517645", "BANCO RIBEIRAO PRETO S.A." },
                    { Guid.Parse("5f9a49fa-89ed-5bb2-8b20-2556f9e1983c"), momento, momento, "743", "00795423", "Banco Semear S.A." },
                    { Guid.Parse("c823f2be-96f7-52b4-aa04-435752268642"), momento, momento, "745", "33479023", "Banco Citibank S.A." },
                    { Guid.Parse("343bab91-0742-5dce-a607-0ef3af2ddce2"), momento, momento, "747", "01023570", "Banco Rabobank International Brasil S.A." },
                    { Guid.Parse("9c4175b9-5aeb-5846-8019-9373fd1b7a3c"), momento, momento, "748", "01181521", "BANCO COOPERATIVO SICREDI S.A." },
                    { Guid.Parse("f90a8370-71f2-5f61-8aed-76724e9c5272"), momento, momento, "751", "29030467", "Scotiabank Brasil S.A. Banco Múltiplo" },
                    { Guid.Parse("f508a3b7-dc29-5f65-8663-99dc9a5cb2f0"), momento, momento, "752", "01522368", "Banco BNP Paribas Brasil S.A." },
                    { Guid.Parse("da1d1522-2258-51e6-8946-6455dcdc5f46"), momento, momento, "753", "74828799", "Novo Banco Continental S.A. - Banco Múltiplo" },
                    { Guid.Parse("6bf399cc-101b-5211-9723-ed0713973a61"), momento, momento, "754", "76543115", "Banco Sistema S.A." },
                    { Guid.Parse("79889b1d-81ef-5067-bfd8-8a14cb3f7d59"), momento, momento, "755", "62073200", "Bank of America Merrill Lynch Banco Múltiplo S.A." },
                    { Guid.Parse("8db58faa-a531-5547-9722-df9a88b69c9d"), momento, momento, "756", "02038232", "BANCO COOPERATIVO SICOOB S.A. - BANCO SICOOB" },
                    { Guid.Parse("93b2f172-c108-58bc-9e4d-b53eaf080919"), momento, momento, "757", "02318507", "BANCO KEB HANA DO BRASIL S.A." },
                    { Guid.Parse("343a8e49-fd59-5864-bd12-9fa8cfb3f38d"), momento, momento, "759", "42963742", "BANSUR JM SOCIEDADE DE CRÉDITO DIRETO S/A" },
                    { Guid.Parse("fa61d9a9-fea2-547d-a0da-0e312633f3d3"), momento, momento, "760", "34139916", "EMCASH SERVIÇOS FINANCEIROS SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A." },
                    { Guid.Parse("09e9ab6b-5d79-5fd2-b435-6bb840c40eec"), momento, momento, "761", "53842122", "URBANO S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("a5cfd35f-d311-5393-85be-2eb119ad1109"), momento, momento, "763", "56106523", "VUE INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("16d4e1fa-d8c1-5daf-995e-fec674814777"), momento, momento, "764", "04306351", "INDEPENDÊNCIA COOPERATIVA DE CRÉDITO E INVESTIMENTO - INDEPENDÊNCIA COOPERATIVA DE CRÉDITO" },
                    { Guid.Parse("c5ca1dec-a87a-5da0-9a49-a64dd536e1fc"), momento, momento, "765", "37753531", "PAGSMILE INSTITUIÇÃO DE PAGAMENTO LTDA." },
                    { Guid.Parse("39458e76-b1e6-5a1e-8f60-ec4d66983e5c"), momento, momento, "766", "52833288", "LB PAY INSTITUIÇÃO DE PAGAMENTO LTDA" },
                    { Guid.Parse("201cd0ad-4d77-5e45-a6d9-bc20ffa78641"), momento, momento, "767", "62264924", "QORE DISTRIBUIDORA DE TITULOS E VALORES MOBILIÁRIOS LTDA" },
                    { Guid.Parse("b8236743-3cab-5ffd-b37f-212baa98607a"), momento, momento, "768", "20443996", "BECKER FINANCEIRA S.A. - CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("a2951f77-f306-50fb-8175-239281f5e5dd"), momento, momento, "769", "24313102", "99PAY INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("eb6b38e2-e2e4-5e2e-bd90-c5f8a25f0030"), momento, momento, "770", "38320462", "V3 INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("fbc69ae2-4d28-5ce1-be91-f1cbfe351c65"), momento, momento, "771", "57824223", "WX INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("30ec0ab8-4a6e-58cb-8523-94f49342ce9b"), momento, momento, "772", "20833992", "COOPERATIVA DE CRÉDITO MÚTUO DOS EMPREGADOS DO CENTRO UNIVERSITÁRIO NEWTON PAIVA LTDA. - CREDIPAIVA - EM LIQUIDAÇÃO EXTRAJUDICIAL" },
                    { Guid.Parse("434cd67f-6c93-51e9-b61f-731a30b339f1"), momento, momento, "773", "53908413", "KIWIFY INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("e064967c-4a76-5710-92e6-3e97c448cff1"), momento, momento, "774", "33959738", "MOVA SOCIEDADE DE EMPRÉSTIMO ENTRE PESSOAS S.A." },
                    { Guid.Parse("f71e3e45-92e0-5e96-bb80-be88cdaf6389"), momento, momento, "775", "47381104", "CONTAAZUL INSTITUICAO DE PAGAMENTO LTDA." },
                    { Guid.Parse("4740bf0c-b8ee-557c-9e59-35beef478f03"), momento, momento, "778", "58674454", "PB SOCIEDADE DE CREDITO DIRETO S.A." },
                    { Guid.Parse("8aaff5ac-1d91-52fd-8f1f-132ee33aec4b"), momento, momento, "780", "12102128", "SAFETYPAY BRASIL INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("88f03647-bb49-52a1-927a-06060d7f2ca1"), momento, momento, "781", "58006471", "BASE DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA." },
                    { Guid.Parse("29c3d49e-481e-5ccb-b8e0-fb7ff76c5e06"), momento, momento, "783", "31680151", "SWAP INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("5e6be32b-bb80-5b2a-9a66-aa95bd062d23"), momento, momento, "785", "53058329", "LA FINTECA INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("957d0815-de01-5de4-8167-2ef1d14d456a"), momento, momento, "786", "52076716", "AWX BRASIL  INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("af374394-36ae-53a5-b3a5-a48e8ea7f811"), momento, momento, "787", "10789035", "ATTRUS INSTITUIÇÃO DE PAGAMENTO S/A" },
                    { Guid.Parse("59ce8b05-632a-5327-86e6-e8da43e09746"), momento, momento, "788", "35713491", "PROTOTYPE INSTITUICAO DE PAGAMENTO S.A." },
                    { Guid.Parse("97c6442c-b21a-5a52-9ea3-a9eabd26f997"), momento, momento, "789", "57654096", "APUSDIGITAL INSTITUICAO DE PAGAMENTO LTDA" },
                    { Guid.Parse("95348d56-b594-5a37-8e1e-57f7fa32f8a8"), momento, momento, "790", "54024532", "MAX INSTITUIÇÃO DE PAGAMENTO LTDA" },
                    { Guid.Parse("f9364b81-1029-58a0-98b3-022ba818a043"), momento, momento, "791", "62448932", "MULTIPLIKE FINANCEIRA S.A. SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO" },
                    { Guid.Parse("100a5843-0028-56ed-9124-a7bacc0f5958"), momento, momento, "792", "44921281", "NIXFIN SOCIEDADE DE CRÉDITO DIRETO S.A." },
                    { Guid.Parse("fef5d9ad-29c9-5ec3-ba34-09e4d830ce40"), momento, momento, "793", "61021673", "MAGALUPAY - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO S.A." },
                    { Guid.Parse("310ae7db-225b-5847-bda8-a35e503fd085"), momento, momento, "794", "44323831", "ATUAL SOCIEDADE CORRETORA DE CÂMBIO LTDA" },
                    { Guid.Parse("b85301d5-c3a4-50e7-9238-fe96c430395d"), momento, momento, "795", "52067630", "BANCO TRATON BRASIL S.A." },
                    { Guid.Parse("95a6b5b7-eb87-5a24-956c-e73d6bd72c57"), momento, momento, "803", "25021356", "DLOCAL BRASIL INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("6a4891ee-c4d9-5c72-99e5-2b5af95706fb"), momento, momento, "804", "32343119", "MÊNTORE INSTITUIÇÃO DE PAGAMENTO S.A." },
                    { Guid.Parse("58a8ad14-4712-5965-8437-362867009f22"), momento, momento, "805", "38486817", "BANCO DE DESENVOLVIMENTO DE MINAS GERAIS S.A.-BDMG" }
                });

            // A aplicação só lê a lista de bancos.
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'clezar_app') THEN
                        REVOKE INSERT, UPDATE, DELETE ON bancos FROM clezar_app;
                    END IF;
                END $$;
                """);

            // Nome único por empresa sem diferenciar maiúsculas de minúsculas (o EF não modela índice sobre expressão).
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_categorias_financeiras_empresa_id_nome ON categorias_financeiras (empresa_id, lower(nome));");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_condicoes_de_pagamento_empresa_id_nome ON condicoes_de_pagamento (empresa_id, lower(nome));");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ix_contas_bancarias_empresa_id_nome ON contas_bancarias (empresa_id, lower(nome));");

            migrationBuilder.Sql(RowLevelSecurity.Aplicar("categorias_financeiras"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("condicoes_de_pagamento"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("contas_bancarias"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("configuracoes_do_meio"));
            migrationBuilder.Sql(RowLevelSecurity.Aplicar("taxas_de_cartao"));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "categorias_financeiras");

            migrationBuilder.DropTable(
                name: "condicoes_de_pagamento");

            migrationBuilder.DropTable(
                name: "taxas_de_cartao");

            migrationBuilder.DropTable(
                name: "configuracoes_do_meio");

            migrationBuilder.DropTable(
                name: "contas_bancarias");

            migrationBuilder.DropTable(
                name: "bancos");
        }
    }
}
