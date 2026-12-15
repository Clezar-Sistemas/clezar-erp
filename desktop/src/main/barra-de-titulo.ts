import type { TemaDaJanela } from "@comum/tipos";

/** Altura do topo do app (ver app/Layout.tsx no renderer), menos a borda de baixo. */
const ALTURA = 59;

/** Botões de janela do Windows desenhados sobre o topo do app, sem fundo próprio; só o traço segue o tema. */
export function botoesDaJanela(tema: TemaDaJanela) {
  return { color: "#00000000", symbolColor: tema === "escuro" ? "#f0f0f2" : "#1d2129", height: ALTURA };
}
