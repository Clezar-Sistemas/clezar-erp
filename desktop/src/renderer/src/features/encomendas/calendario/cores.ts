import type { SituacaoNoCalendario } from "./calendario";

/** O fundo de cada situação, nos marcadores do mês, na semana e na legenda. */
export const COR_DA_SITUACAO: Record<SituacaoNoCalendario, string> = { novo: "bg-suave", producao: "bg-acao-amarelo", parcial: "bg-alerta", pronta: "bg-acao-verde", atrasada: "bg-perigo" };
