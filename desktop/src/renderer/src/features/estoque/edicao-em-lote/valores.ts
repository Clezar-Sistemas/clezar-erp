import type { PedidoDeEdicaoEmLote } from "./api";

export type ModoDoPreco = "manter" | "valor" | "aumentar" | "reduzir";

export interface PrecoEmEdicao {
  modo: ModoDoPreco;
  /** Centavos, no modo "valor". */
  valor: number;
  /** Percentual digitado ("7,5"), nos modos "aumentar" e "reduzir". */
  percentual: string;
}

export const precoSemMudanca = (): PrecoEmEdicao => ({ modo: "manter", valor: 0, percentual: "" });

/** O percentual com sinal, ou nulo se o que foi digitado não vale (de 0,01 a 1000 para mais, até 99 para menos). */
export function percentualDe(p: PrecoEmEdicao): number | null {
  const n = Number(p.percentual.replace(",", "."));
  if (!/^\d+([,.]\d{1,2})?$/.test(p.percentual) || n <= 0 || n > (p.modo === "reduzir" ? 99 : 1000)) return null;
  return p.modo === "reduzir" ? -n : n;
}

/** Como o servidor faz: o preço novo em centavos. Nulo enquanto a mudança não está completa. */
export function precoNovo(atual: number, p: PrecoEmEdicao): number | null {
  if (p.modo === "manter") return atual;
  if (p.modo === "valor") return p.valor;
  const pct = percentualDe(p);
  return pct === null ? null : Math.round((atual * (10000 + Math.round(pct * 100))) / 10000);
}

export function ajusteDoPedido(p: PrecoEmEdicao): PedidoDeEdicaoEmLote["precoVarejo"] {
  if (p.modo === "manter") return null;
  if (p.modo === "valor") return { tipo: "ValorNovo", valor: (p.valor / 100).toFixed(2) };
  return { tipo: "Percentual", valor: percentualDe(p) ?? 0 };
}
