import { describe, expect, it } from "vitest";
import { decimalComDuasCasas, decimalDoTexto, decimalParaTexto, inteiroDoTexto } from "@/shared/lib/numeros";
import { rotuloDoBanco } from "@/features/financeiro/bancos/useBancos";
import { deContaParaValores, esquemaDeConta, paraPedido as contaParaPedido, VALORES_EM_BRANCO as CONTA_EM_BRANCO } from "@/features/financeiro/contas/valores";
import { diasDosVencimentos, esquemaDeCondicao, paraPedido as condicaoParaPedido, resumoDaCondicao } from "@/features/compras/condicoes/valores";
import {
  celulasDasTaxas,
  chaveDaCelula,
  copiarColuna,
  interpretarChave,
  linhasDaTabela,
  linhasPara,
  preencherColuna,
  soUmaParcela,
  taxasDasCelulas,
  temTaxaEmBandeiraSecundaria,
} from "@/features/financeiro/meios/taxas";
import {
  ajustarAoTipo,
  deMeioParaValores,
  ehCredito,
  esquemaDeMeio,
  padraoDoTipo,
  paraPedido as meioParaPedido,
  podeSerParcelado,
  rotuloDoTipo,
  temTabelaDeTaxas,
  temTaxaAPagar,
  TIPOS,
  VALORES_EM_BRANCO as MEIO_EM_BRANCO,
} from "@/features/financeiro/meios/valores";
import type { MeioCompleto } from "@/features/financeiro/meios/api";
import { MODULOS, moduloDaRota, tituloDaRota } from "@/app/modulos";

describe("números digitados", () => {
  it("lê inteiros só com dígitos", () => {
    expect(inteiroDoTexto("30")).toBe(30);
    expect(inteiroDoTexto(" 7 ")).toBe(7);
    for (const ruim of ["", "-1", "1,5", "abc"]) expect(inteiroDoTexto(ruim)).toBeNaN();
  });

  it("lê decimais com vírgula ou ponto e devolve com vírgula", () => {
    expect(decimalDoTexto("2,5")).toBe(2.5);
    expect(decimalDoTexto("2.5")).toBe(2.5);
    expect(decimalDoTexto("0")).toBe(0);
    for (const ruim of ["", ",5", "2,5,1", "x"]) expect(decimalDoTexto(ruim)).toBeNaN();
    expect(decimalParaTexto(2.5)).toBe("2,5");
    expect(decimalParaTexto("3.1")).toBe("3,1");
  });
});

describe("banco", () => {
  it("o rótulo do seletor traz o código antes do nome", () => {
    expect(rotuloDoBanco({ codigo: "341", nome: "ITAÚ UNIBANCO S.A." })).toBe("341 · ITAÚ UNIBANCO S.A.");
  });
});

describe("conta bancária", () => {
  it("conta no banco exige o banco; o caixa não", () => {
    expect(esquemaDeConta.safeParse({ ...CONTA_EM_BRANCO, nome: "Itaú PJ" }).success).toBe(false);
    expect(esquemaDeConta.safeParse({ ...CONTA_EM_BRANCO, nome: "Itaú PJ", bancoId: "b1" }).success).toBe(true);
    expect(esquemaDeConta.safeParse({ ...CONTA_EM_BRANCO, nome: "Caixa da loja", tipo: "Caixa" }).success).toBe(true);
  });

  it("o pedido do caixa não leva banco, agência nem número, e o saldo vai em reais", () => {
    const pedido = contaParaPedido({ ...CONTA_EM_BRANCO, nome: " Caixa ", tipo: "Caixa", bancoId: "b1", agencia: "1", numero: "2", saldoInicial: 10050 }, null);
    expect(pedido).toEqual({ nome: "Caixa", tipo: "Caixa", bancoId: null, agencia: null, numero: null, saldoInicial: 100.5, versao: null });
  });

  it("agência e número em branco viram nulos e o saldo volta para centavos", () => {
    const pedido = contaParaPedido({ ...CONTA_EM_BRANCO, nome: "Itaú", bancoId: "b1", agencia: " 0001 ", numero: "  " }, 3);
    expect(pedido).toMatchObject({ agencia: "0001", numero: null, bancoId: "b1", versao: 3 });
    expect(deContaParaValores({ id: "c", nome: "Itaú", tipo: "ContaCorrente", bancoId: "b1", banco: "Itaú", agencia: null, numero: null, saldoInicial: 1234.56, ativo: true, versao: 1 }).saldoInicial).toBe(123456);
  });
});

describe("condição de pagamento", () => {
  const base = { nome: "30/60/90", numeroDeParcelas: "3", primeiroVencimentoEmDias: "30", intervaloEmDias: "30" };

  it("calcula os vencimentos e o resumo", () => {
    expect(diasDosVencimentos(3, 30, 30)).toEqual([30, 60, 90]);
    expect(diasDosVencimentos(1, 0, 0)).toEqual([0]);
    expect(diasDosVencimentos(0, 0, 0)).toEqual([]);
    expect(resumoDaCondicao({ numeroDeParcelas: 3, primeiroVencimentoEmDias: 30, intervaloEmDias: 30 })).toBe("30/60/90 dias");
    expect(resumoDaCondicao({ numeroDeParcelas: 1, primeiroVencimentoEmDias: 0, intervaloEmDias: 0 })).toBe("À vista");
    expect(resumoDaCondicao({ numeroDeParcelas: 1, primeiroVencimentoEmDias: 30, intervaloEmDias: 0 })).toBe("Em 30 dias");
  });

  it("valida a faixa e exige o intervalo só com mais de uma parcela", () => {
    expect(esquemaDeCondicao.safeParse(base).success).toBe(true);
    expect(esquemaDeCondicao.safeParse({ ...base, intervaloEmDias: "0" }).success).toBe(false);
    expect(esquemaDeCondicao.safeParse({ ...base, numeroDeParcelas: "1", primeiroVencimentoEmDias: "0", intervaloEmDias: "0" }).success).toBe(true);
    expect(esquemaDeCondicao.safeParse({ ...base, numeroDeParcelas: "61" }).success).toBe(false);
    expect(esquemaDeCondicao.safeParse({ ...base, numeroDeParcelas: "0" }).success).toBe(false);
    expect(esquemaDeCondicao.safeParse({ ...base, primeiroVencimentoEmDias: "366" }).success).toBe(false);
    expect(esquemaDeCondicao.safeParse({ ...base, primeiroVencimentoEmDias: "" }).success).toBe(false);
  });

  it("à vista zera o intervalo no pedido", () => {
    expect(condicaoParaPedido({ ...base, numeroDeParcelas: "1", primeiroVencimentoEmDias: "0", intervaloEmDias: "15" }, null)).toMatchObject({ numeroDeParcelas: 1, intervaloEmDias: 0 });
    expect(condicaoParaPedido(base, 2)).toEqual({ nome: "30/60/90", numeroDeParcelas: 3, primeiroVencimentoEmDias: 30, intervaloEmDias: 30, versao: 2 });
  });
});

describe("tabela de taxas do cartão", () => {
  const credito = linhasDaTabela(true);

  it("no crédito tem à vista e de 2x a 12x; no débito, uma linha só", () => {
    expect(credito.map((l) => l.rotulo)).toEqual(["À vista", ...Array.from({ length: 11 }, (_, i) => `${i + 2}x`)]);
    expect(credito[0]).toMatchObject({ id: "P1", parcelas: 1 });
    expect(credito[3]).toMatchObject({ id: "P4", parcelas: 4 });
    expect(linhasDaTabela(false)).toEqual([{ id: "P1", rotulo: "Débito", parcelas: 1 }]);
  });

  it("a chave da célula vai e volta, e chave estranha é ignorada", () => {
    expect(chaveDaCelula("P3", "Visa")).toBe("P3_Visa");
    expect(interpretarChave("P3_Visa")).toEqual({ parcelas: 3, bandeira: "Visa" });
    expect(interpretarChave("P1_Qualquer")).toEqual({ parcelas: 1, bandeira: "Qualquer" });
    for (const ruim of ["", "X1_Visa", "P3", "P3_Marte", "P_Visa", "C3_Visa", "D1_Visa"]) expect(interpretarChave(ruim)).toBeNull();
  });

  it("o percentual é digitado com vírgula e no máximo duas casas", () => {
    expect(decimalComDuasCasas("2.5")).toBe("2,5");
    expect(decimalComDuasCasas("3,149")).toBe("3,14");
    expect(decimalComDuasCasas("abc1x,2")).toBe("1,2");
    expect(decimalComDuasCasas("1234")).toBe("123");
  });

  it("as taxas viram células e as células preenchidas voltam a ser taxas", () => {
    const celulas = celulasDasTaxas([
      { bandeira: "Visa", parcelas: 1, taxaPercentual: 1.2 },
      { bandeira: "Elo", parcelas: 12, taxaPercentual: 6 },
    ]);
    expect(celulas).toEqual({ P1_Visa: "1,2", P12_Elo: "6" });

    const taxas = taxasDasCelulas({ P1_Visa: "1,2", P1_Qualquer: "3,1", P3_Elo: "", P3_Visa: " 4,5 ", P2_Elo: "0", X9_Visa: "5", P4_Visa: undefined }, true);
    expect(taxas).toHaveLength(4);
    expect(taxas).toEqual(
      expect.arrayContaining([
        { bandeira: "Visa", parcelas: 1, taxaPercentual: 1.2 },
        { bandeira: "Qualquer", parcelas: 1, taxaPercentual: 3.1 },
        { bandeira: "Visa", parcelas: 3, taxaPercentual: 4.5 },
        { bandeira: "Elo", parcelas: 2, taxaPercentual: 0 },
      ]),
    );
  });

  it("no débito só a linha de 1 parcela vira taxa", () => {
    const celulas = { P1_Visa: "1,2", P3_Visa: "4,5" };
    expect(taxasDasCelulas(celulas, false)).toEqual([{ bandeira: "Visa", parcelas: 1, taxaPercentual: 1.2 }]);
    expect(soUmaParcela(celulas)).toEqual({ P1_Visa: "1,2" });
  });

  it("mostra mais linhas só quando já há taxa com mais parcelas, e mais colunas só quando há taxa nelas", () => {
    expect(linhasPara(true, { P12_Visa: "5" })).toHaveLength(12);
    expect(linhasPara(true, { P18_Visa: "7" }).at(-1)).toMatchObject({ id: "P18", parcelas: 18 });
    expect(linhasPara(true, { P18_Visa: "" })).toHaveLength(12);
    // O débito tem uma linha só, haja o que houver na tabela.
    expect(linhasPara(false, { P18_Visa: "7" })).toHaveLength(1);
    expect(temTaxaEmBandeiraSecundaria({ P1_Visa: "3" })).toBe(false);
    expect(temTaxaEmBandeiraSecundaria({ P1_Cabal: "3" })).toBe(true);
    expect(temTaxaEmBandeiraSecundaria({ P1_Cabal: "" })).toBe(false);
  });

  it("copia uma coluna inteira para outra, inclusive as células vazias", () => {
    const origem = { P1_Visa: "1,2", P2_Visa: "3,1", P3_Visa: "", P1_Elo: "9", P5_Elo: "8" };
    const copiado = copiarColuna(origem, credito, "Visa", "Elo");
    expect(copiado.P1_Elo).toBe("1,2");
    expect(copiado.P2_Elo).toBe("3,1");
    expect(copiado.P3_Elo).toBe("");
    // O que estava na de destino e não existe na de origem é apagado: a coluna fica igual.
    expect(copiado.P5_Elo).toBe("");
    expect(copiado.P1_Visa).toBe("1,2");
  });

  it("preenche uma coluna inteira com o mesmo percentual", () => {
    const preenchido = preencherColuna({ P1_Elo: "1" }, credito, "Visa", "3");
    expect(preenchido.P1_Visa).toBe("3");
    expect(preenchido.P12_Visa).toBe("3");
    expect(preenchido.P1_Elo).toBe("1");
    expect(Object.keys(preenchido)).toHaveLength(1 + 12);
    expect(Object.keys(preencherColuna({}, linhasDaTabela(false), "Qualquer", "4"))).toEqual(["P1_Qualquer"]);
  });
});

describe("meio de pagamento", () => {
  const registro = (extra: Partial<MeioCompleto> = {}): MeioCompleto => ({
    id: "m1",
    nome: "Crédito Stone",
    tipo: "CartaoDeCredito",
    aceitaParcelas: true,
    quemPagaATaxa: "Empresa",
    aguardaConciliacao: true,
    contaBancariaId: "c1",
    contaBancaria: "Itaú PJ",
    prazoEmDiasUteis: 1,
    modo: "TudoJunto",
    operadoraId: null,
    operadora: null,
    taxas: [{ bandeira: "Visa", parcelas: 3, taxaPercentual: 4.5 }],
    ativo: true,
    versao: 4,
    ...extra,
  });

  it("o tipo decide o que o meio pode ter", () => {
    expect(TIPOS.map((t) => t.valor)).toEqual(["Dinheiro", "Pix", "CartaoDeDebito", "CartaoDeCredito", "Boleto", "Transferencia", "Outros"]);
    expect(TIPOS.filter((t) => podeSerParcelado(t.valor)).map((t) => t.valor)).toEqual(["CartaoDeCredito", "Boleto"]);
    expect(TIPOS.filter((t) => temTabelaDeTaxas(t.valor)).map((t) => t.valor)).toEqual(["CartaoDeDebito", "CartaoDeCredito"]);
    expect(TIPOS.filter((t) => temTaxaAPagar(t.valor)).map((t) => t.valor)).toEqual(["Pix", "CartaoDeDebito", "CartaoDeCredito"]);
    expect(ehCredito("CartaoDeCredito")).toBe(true);
    expect(ehCredito("CartaoDeDebito")).toBe(false);
    expect(rotuloDoTipo("CartaoDeDebito")).toBe("Cartão de débito");
  });

  it("cada tipo tem o padrão de um meio novo, sem contrariar a própria regra", () => {
    expect(padraoDoTipo("CartaoDeCredito")).toEqual({ aceitaParcelas: true, aguardaConciliacao: true, prazoEmDiasUteis: "1" });
    expect(padraoDoTipo("CartaoDeDebito")).toEqual({ aceitaParcelas: false, aguardaConciliacao: true, prazoEmDiasUteis: "1" });
    expect(padraoDoTipo("Dinheiro")).toEqual({ aceitaParcelas: false, aguardaConciliacao: false, prazoEmDiasUteis: "0" });
    for (const t of TIPOS) expect(!padraoDoTipo(t.valor).aceitaParcelas || podeSerParcelado(t.valor)).toBe(true);
  });

  it("o servidor vira o formulário, com a tabela de taxas vinda do meio", () => {
    expect(deMeioParaValores(registro())).toEqual({
      nome: "Crédito Stone",
      tipo: "CartaoDeCredito",
      aceitaParcelas: true,
      quemPagaATaxa: "Empresa",
      aguardaConciliacao: true,
      contaBancariaId: "c1",
      prazoEmDiasUteis: "1",
      modo: "TudoJunto",
      operadoraId: "",
      taxas: { P3_Visa: "4,5" },
    });
    expect(deMeioParaValores(registro({ contaBancariaId: null, contaBancaria: null, taxas: [] }))).toMatchObject({ contaBancariaId: "", taxas: {} });
  });

  it("trocar o tipo de um meio novo aplica o padrão do tipo novo e tira o que ele não pode ter", () => {
    const credito = deMeioParaValores(registro());
    const paraPix = ajustarAoTipo(credito, "Pix", true);
    expect(paraPix).toMatchObject({ tipo: "Pix", aceitaParcelas: false, aguardaConciliacao: false, prazoEmDiasUteis: "0", taxas: {} });

    const paraDebito = ajustarAoTipo({ ...credito, taxas: { P1_Visa: "1,2", P3_Visa: "4,5" } }, "CartaoDeDebito", true);
    expect(paraDebito).toMatchObject({ tipo: "CartaoDeDebito", aceitaParcelas: false, aguardaConciliacao: true, taxas: { P1_Visa: "1,2" } });
  });

  it("trocar o tipo de um meio que já existe mantém os parâmetros e tira só o que o tipo novo não pode ter", () => {
    const credito = { ...deMeioParaValores(registro()), prazoEmDiasUteis: "5", aguardaConciliacao: false };
    const paraDebito = ajustarAoTipo({ ...credito, taxas: { P1_Visa: "1,2", P3_Visa: "4,5" } }, "CartaoDeDebito", false);
    expect(paraDebito).toMatchObject({ tipo: "CartaoDeDebito", aceitaParcelas: false, prazoEmDiasUteis: "5", aguardaConciliacao: false, taxas: { P1_Visa: "1,2" } });
    expect(ajustarAoTipo(credito, "Boleto", false)).toMatchObject({ aceitaParcelas: true, taxas: {} });
  });

  it("confere o nome, o prazo e cada percentual preenchido; célula vazia vale", () => {
    const base = deMeioParaValores(registro());
    expect(esquemaDeMeio.safeParse(base).success).toBe(true);
    expect(esquemaDeMeio.safeParse(MEIO_EM_BRANCO).success).toBe(false);
    expect(esquemaDeMeio.safeParse({ ...MEIO_EM_BRANCO, nome: "Dinheiro" }).success).toBe(true);
    expect(esquemaDeMeio.safeParse({ ...base, taxas: { P1_Visa: "1,2", P2_Visa: "", P3_Visa: undefined } }).success).toBe(true);
    expect(esquemaDeMeio.safeParse({ ...base, taxas: { P1_Visa: "101" } }).success).toBe(false);
    expect(esquemaDeMeio.safeParse({ ...base, taxas: { P1_Visa: "x" } }).success).toBe(false);
    for (const prazo of ["366", "", "-1", "1,5"]) expect(esquemaDeMeio.safeParse({ ...base, prazoEmDiasUteis: prazo }).success).toBe(false);
  });

  it("o pedido leva só o que o tipo pode ter", () => {
    const credito = meioParaPedido(deMeioParaValores(registro()), 4);
    expect(credito).toEqual({
      nome: "Crédito Stone",
      tipo: "CartaoDeCredito",
      aceitaParcelas: true,
      quemPagaATaxa: "Empresa",
      aguardaConciliacao: true,
      contaBancariaId: "c1",
      prazoEmDiasUteis: 1,
      modo: "TudoJunto",
      operadoraId: null,
      taxas: [{ bandeira: "Visa", parcelas: 3, taxaPercentual: 4.5 }],
      versao: 4,
    });

    // Dinheiro nunca é parcelado nem leva taxas, mesmo que o formulário tenha sobras.
    const sobras = { ...deMeioParaValores(registro({ nome: "Dinheiro", tipo: "Dinheiro", contaBancariaId: null })), aceitaParcelas: true, taxas: { P1_Visa: "3" } };
    expect(meioParaPedido(sobras, null)).toMatchObject({ aceitaParcelas: false, taxas: [], contaBancariaId: null, versao: null });

    // Débito só leva a linha de 1 parcela.
    const debito = { ...deMeioParaValores(registro({ tipo: "CartaoDeDebito" })), taxas: { P1_Visa: "1,2", P3_Visa: "9" } };
    expect(meioParaPedido(debito, 1)).toMatchObject({ aceitaParcelas: false, taxas: [{ bandeira: "Visa", parcelas: 1, taxaPercentual: 1.2 }] });
  });
});

describe("navegação dos módulos Financeiro e Compras", () => {
  it("as telas do Financeiro pertencem ao módulo e têm título de aba", () => {
    for (const rota of ["financeiro/contas", "financeiro/categorias", "financeiro/meios-de-pagamento"]) {
      expect(moduloDaRota(rota)?.id).toBe("financeiro");
      expect(moduloDaRota(`${rota}/novo`)?.id).toBe("financeiro");
    }
    expect(tituloDaRota("financeiro/meios-de-pagamento")).toBe("Meios de pagamento");
    expect(tituloDaRota("financeiro/meios-de-pagamento/m1/editar")).toBe("Cadastro de meio de pagamento");
    expect(tituloDaRota("financeiro/contas/c1/editar")).toBe("Cadastro de conta bancária");
  });

  it("a condição de pagamento é de Compras, e a venda não tem cadastro de forma", () => {
    expect(moduloDaRota("compras/condicoes-de-pagamento")?.id).toBe("compras");
    expect(moduloDaRota("compras/condicoes-de-pagamento/novo")?.id).toBe("compras");
    expect(tituloDaRota("compras/condicoes-de-pagamento")).toBe("Condições de pagamento");
    expect(tituloDaRota("compras/condicoes-de-pagamento/c1/editar")).toBe("Cadastro de condição de pagamento");
    expect(moduloDaRota("financeiro/condicoes-de-pagamento")?.id).toBe("financeiro");
    expect(MODULOS.find((m) => m.id === "financeiro")?.frentes?.cadastros?.some((i) => i.id.includes("condicoes"))).toBe(false);
    expect(MODULOS.find((m) => m.id === "vendas")?.frentes?.cadastros?.some((i) => /forma|condicoes|meio/.test(i.id))).toBe(false);
  });
});
