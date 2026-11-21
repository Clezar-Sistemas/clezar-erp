import { decimalDoTexto, decimalParaTexto } from "@/shared/lib/numeros";
import type { TaxaDeCartao } from "./api";

/** A tabela de taxas de um meio de cartão: as células (uma por linha e bandeira), as linhas, as colunas e os atalhos de preenchimento. */

export type Bandeira = TaxaDeCartao["bandeira"];

/** O que a tabela guarda no formulário: cada célula é um texto, e vazia (ou nunca tocada, que o formulário guarda como indefinida) é "sem taxa". */
export type Celulas = Record<string, string | undefined>;

/**
 * As bandeiras, na ordem das colunas. `Qualquer` é a taxa que vale quando a venda não diz a bandeira (ou não há taxa para ela).
 * As `principal` aparecem sempre; as outras, só em "Mostrar todas as bandeiras" (ou se já tiverem taxa).
 */
export const BANDEIRAS: { id: Bandeira; rotulo: string; principal: boolean }[] = [
  { id: "Qualquer", rotulo: "Qualquer bandeira", principal: true },
  { id: "Visa", rotulo: "Visa", principal: true },
  { id: "Mastercard", rotulo: "Mastercard", principal: true },
  { id: "Elo", rotulo: "Elo", principal: true },
  { id: "Hipercard", rotulo: "Hipercard", principal: false },
  { id: "Amex", rotulo: "Amex", principal: true },
  { id: "Sorocred", rotulo: "Sorocred", principal: false },
  { id: "Diners", rotulo: "Diners", principal: false },
  { id: "Aura", rotulo: "Aura", principal: false },
  { id: "Cabal", rotulo: "Cabal", principal: false },
  { id: "Outras", rotulo: "Outras", principal: false },
];

/** Quantas parcelas a tabela do crédito mostra de início. Taxas com mais parcelas (até 24) que já estejam salvas ganham as linhas que faltam. */
export const PARCELAS_NA_TABELA = 12;

export interface LinhaDaTabela {
  /** "P1" (uma parcela) ou "P3" (três parcelas). */
  id: string;
  rotulo: string;
  parcelas: number;
}

/** As linhas da tabela: no débito, uma só; no crédito, à vista e de 2 em diante, até `ate` parcelas. */
export function linhasDaTabela(credito: boolean, ate = PARCELAS_NA_TABELA): LinhaDaTabela[] {
  if (!credito) return [{ id: "P1", rotulo: "Débito", parcelas: 1 }];
  return [
    { id: "P1", rotulo: "À vista", parcelas: 1 },
    ...Array.from({ length: Math.max(ate, 2) - 1 }, (_, i) => ({ id: `P${i + 2}`, rotulo: `${i + 2}x`, parcelas: i + 2 })),
  ];
}

/** O nome do campo de uma célula: linha e bandeira, sem ponto (o ponto separa níveis no formulário). */
export const chaveDaCelula = (linhaId: string, bandeira: Bandeira) => `${linhaId}_${bandeira}`;

const CHAVE = /^P(\d+)_([A-Za-z]+)$/;

export function interpretarChave(chave: string): { parcelas: number; bandeira: Bandeira } | null {
  const achou = CHAVE.exec(chave);
  if (!achou) return null;
  const bandeira = BANDEIRAS.find((b) => b.id === achou[2]);
  return bandeira ? { parcelas: Number(achou[1]), bandeira: bandeira.id } : null;
}

/** A célula tem algum valor digitado? */
export const preenchida = (texto: string | undefined): texto is string => texto !== undefined && texto.trim() !== "";

/** O percentual digitado vale (0 a 100)? */
export const percentualValido = (texto: string) => decimalDoTexto(texto) >= 0 && decimalDoTexto(texto) <= 100;

/** As taxas salvas viram células da tabela. */
export function celulasDasTaxas(taxas: TaxaDeCartao[]): Celulas {
  const celulas: Celulas = {};
  for (const t of taxas) celulas[chaveDaCelula(`P${t.parcelas}`, t.bandeira)] = decimalParaTexto(t.taxaPercentual);
  return celulas;
}

/** As células preenchidas viram taxas do pedido. No débito só entra a linha de 1 parcela. */
export function taxasDasCelulas(celulas: Celulas, credito: boolean): TaxaDeCartao[] {
  const taxas: TaxaDeCartao[] = [];
  for (const [chave, texto] of Object.entries(celulas)) {
    const celula = interpretarChave(chave);
    if (celula && preenchida(texto) && (credito || celula.parcelas === 1)) taxas.push({ ...celula, taxaPercentual: decimalDoTexto(texto) });
  }
  return taxas;
}

/** As linhas que a tabela precisa mostrar: as de sempre e as de mais parcelas que já tenham taxa. */
export function linhasPara(credito: boolean, celulas: Celulas): LinhaDaTabela[] {
  const maior = Object.entries(celulas)
    .filter(([, texto]) => preenchida(texto))
    .map(([chave]) => interpretarChave(chave)?.parcelas ?? 0)
    .reduce((a, b) => Math.max(a, b), PARCELAS_NA_TABELA);
  return linhasDaTabela(credito, maior);
}

/** Há taxa preenchida em alguma bandeira que não aparece de início? Então a tabela já abre mostrando todas. */
export function temTaxaEmBandeiraSecundaria(celulas: Celulas): boolean {
  return Object.entries(celulas).some(([chave, texto]) => preenchida(texto) && BANDEIRAS.some((b) => !b.principal && interpretarChave(chave)?.bandeira === b.id));
}

/** Copia a coluna de uma bandeira para outra (célula a célula, vazias também). */
export function copiarColuna(celulas: Celulas, linhas: LinhaDaTabela[], de: Bandeira, para: Bandeira): Celulas {
  const resultado = { ...celulas };
  for (const l of linhas) resultado[chaveDaCelula(l.id, para)] = celulas[chaveDaCelula(l.id, de)] ?? "";
  return resultado;
}

/** Põe o mesmo percentual em todas as linhas de uma coluna. */
export function preencherColuna(celulas: Celulas, linhas: LinhaDaTabela[], bandeira: Bandeira, valor: string): Celulas {
  const resultado = { ...celulas };
  for (const l of linhas) resultado[chaveDaCelula(l.id, bandeira)] = valor;
  return resultado;
}

/** Tira da tabela o que um débito não tem: só a linha de 1 parcela sobrevive. */
export function soUmaParcela(celulas: Celulas): Celulas {
  return Object.fromEntries(Object.entries(celulas).filter(([chave]) => interpretarChave(chave)?.parcelas === 1));
}
