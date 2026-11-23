import { decimalDoTexto } from "@/shared/lib/numeros";
import type { StatusDaCompra } from "./api";

export const STATUS_DA_COMPRA: { valor: StatusDaCompra; rotulo: string }[] = [
  { valor: "Registrada", rotulo: "Registrada" },
  { valor: "Cancelada", rotulo: "Cancelada" },
];

export const rotuloDoStatus = (status: StatusDaCompra) => STATUS_DA_COMPRA.find((s) => s.valor === status)?.rotulo ?? status;

/** Um item da compra como a pessoa o digita: tudo texto, até conferir na hora de registrar. */
export interface ItemEmEdicao {
  chave: string;
  descricao: string;
  unidade: string;
  quantidade: string;
  valorUnitario: string;
}

export const itemEmBranco = (): ItemEmEdicao => ({ chave: crypto.randomUUID(), descricao: "", unidade: "un", quantidade: "", valorUnitario: "" });

const CASAS_DA_QUANTIDADE = 3;
const CASAS_DO_VALOR = 4;
const LIMITE = 999_999;

function casas(texto: string): number {
  return texto.trim().replace(",", ".").split(".")[1]?.length ?? 0;
}

/** A quantidade digitada ("2,5"), ou NaN se vazia, zero, com mais de 3 casas ou acima do limite. */
export function quantidadeDoItem(texto: string): number {
  const n = decimalDoTexto(texto);
  return n > 0 && n <= LIMITE && casas(texto) <= CASAS_DA_QUANTIDADE ? n : Number.NaN;
}

/** O valor unitário digitado ("12,5"), ou NaN se vazio, com mais de 4 casas ou acima do limite. Zero vale (brinde). */
export function valorUnitarioDoItem(texto: string): number {
  const n = decimalDoTexto(texto);
  return n >= 0 && n <= LIMITE && casas(texto) <= CASAS_DO_VALOR ? n : Number.NaN;
}

/**
 * Quantidade × valor unitário, em centavos inteiros e arredondado como o servidor (meio centavo sobe). A conta é feita em inteiros
 * (milésimos × décimos de milésimo) para não sofrer erro de ponto flutuante.
 */
export function totalDoItemEmCentavos(quantidade: number, valorUnitario: number): number {
  const milesimos = BigInt(Math.round(quantidade * 1000));
  const decimosDeMilesimo = BigInt(Math.round(valorUnitario * 10000));
  return Number((milesimos * decimosDeMilesimo + 50000n) / 100000n);
}

export interface TotaisDaCompra {
  subtotal: number;
  total: number;
}

/** O subtotal dos itens que já têm quantidade e valor, e o total (menos o desconto, mais o frete), tudo em centavos. */
export function totaisDaCompra(itens: ItemEmEdicao[], descontoEmCentavos: number, freteEmCentavos: number): TotaisDaCompra {
  const subtotal = itens.reduce((soma, i) => {
    const q = quantidadeDoItem(i.quantidade);
    const v = valorUnitarioDoItem(i.valorUnitario);
    return soma + (Number.isNaN(q) || Number.isNaN(v) ? 0 : totalDoItemEmCentavos(q, v));
  }, 0);
  return { subtotal, total: subtotal - descontoEmCentavos + freteEmCentavos };
}

/** O que a condição de pagamento define: quantas parcelas e quando vencem. */
export interface PrazoDaCondicao {
  numeroDeParcelas: number;
  primeiroVencimentoEmDias: number;
  intervaloEmDias: number;
}

/** À vista: uma parcela só, vencendo na data da compra. É a única que pode ser paga na hora. */
export const ehAVista = (c: PrazoDaCondicao) => c.numeroDeParcelas === 1 && c.primeiroVencimentoEmDias === 0;

export interface ParcelaDaPrevia {
  numero: number;
  vencimento: string;
  valor: number;
}

/** Sábado e domingo vão para a segunda-feira, como nos títulos do servidor (sem calendário de feriados). */
function proximoDiaUtil(dia: Date): Date {
  const diaDaSemana = dia.getUTCDay();
  if (diaDaSemana === 6) dia.setUTCDate(dia.getUTCDate() + 2);
  else if (diaDaSemana === 0) dia.setUTCDate(dia.getUTCDate() + 1);
  return dia;
}

/**
 * A prévia das parcelas que a compra vai gerar, igual à conta do servidor: valores em centavos com o resto na última parcela, e os
 * vencimentos por dias corridos a partir da data da compra, empurrados para a segunda-feira se caírem no fim de semana.
 * `data` é "aaaa-mm-dd". Sem data ou sem total, não há prévia.
 */
export function previaDasParcelas(totalEmCentavos: number, condicao: PrazoDaCondicao, data: string): ParcelaDaPrevia[] {
  const base = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!base || totalEmCentavos <= 0 || condicao.numeroDeParcelas < 1) return [];
  const n = condicao.numeroDeParcelas;
  const igual = Math.floor(totalEmCentavos / n);
  return Array.from({ length: n }, (_, i) => {
    const dia = new Date(Date.UTC(Number(base[1]), Number(base[2]) - 1, Number(base[3]) + condicao.primeiroVencimentoEmDias + i * condicao.intervaloEmDias));
    return {
      numero: i + 1,
      vencimento: proximoDiaUtil(dia).toISOString().slice(0, 10),
      valor: i === n - 1 ? totalEmCentavos - igual * (n - 1) : igual,
    };
  });
}

/** A rota da lista de compras: é a "chave" que avisa as telas abertas de que as compras mudaram. */
export const RAIZ_DAS_COMPRAS = "compras/compras";
