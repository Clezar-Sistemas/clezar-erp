import type { EncomendaResumo, StatusDaEncomenda } from "@/features/encomendas/registros/api";

/** O que ainda espera produção ou entrega: é o que a fila do Início mostra. */
export const STATUS_NA_FILA: StatusDaEncomenda[] = ["Aberta", "EmProducao", "Pronta"];

/** Junta as listas de cada situação na ordem da fila: a previsão mais próxima primeiro (empate: o número menor). */
export function montarFila(listas: EncomendaResumo[][]): EncomendaResumo[] {
  return listas
    .flat()
    .filter((e) => STATUS_NA_FILA.includes(e.status))
    .sort((a, b) => a.previsaoDeEntrega.localeCompare(b.previsaoDeEntrega) || Number(a.numero) - Number(b.numero));
}

/** Quantas peças ainda faltam fabricar. */
export const faltaFabricarNaFila = (e: Pick<EncomendaResumo, "pedidas" | "fabricadas">) => Math.max(0, Number(e.pedidas) - Number(e.fabricadas));

/** Já tem peça fabricada esperando o cliente? Aí o próximo passo é entregar. */
export const temParaEntregar = (e: Pick<EncomendaResumo, "fabricadas" | "entregues">) => Number(e.fabricadas) - Number(e.entregues) > 0;
