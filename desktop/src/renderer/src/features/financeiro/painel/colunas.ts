import type { DiaDoFluxo } from "@/features/financeiro/consultas/api";

export interface FaixaDoFluxo {
  de: string;
  ate: string;
  entra: number;
  sai: number;
}

/** Junta os dias do fluxo em faixas de `tamanho` dias (em 90 dias, uma coluna por semana). Soma em centavos. */
export function emFaixas(dias: DiaDoFluxo[], tamanho: number): FaixaDoFluxo[] {
  const faixas: FaixaDoFluxo[] = [];
  for (let i = 0; i < dias.length; i += tamanho) {
    const parte = dias.slice(i, i + tamanho);
    const soma = (campo: "aReceber" | "aPagar") => parte.reduce((s, d) => s + Math.round(Number(d[campo]) * 100), 0) / 100;
    faixas.push({ de: parte[0]!.data, ate: parte.at(-1)!.data, entra: soma("aReceber"), sai: soma("aPagar") });
  }
  return faixas;
}
