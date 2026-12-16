export type PeriodoDeVendas = "hoje" | "ontem" | "7dias" | "30dias" | "mes";

export const PERIODOS_DE_VENDAS: { valor: PeriodoDeVendas; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "ontem", rotulo: "Ontem" },
  { valor: "7dias", rotulo: "7 dias" },
  { valor: "30dias", rotulo: "30 dias" },
  { valor: "mes", rotulo: "Este mês" },
];

const dois = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const deIso = (texto: string) => {
  const [a = 0, m = 1, d = 1] = texto.split("-").map(Number);
  return new Date(a, m - 1, d, 12);
};
const somar = (texto: string, dias: number) => {
  const d = deIso(texto);
  d.setDate(d.getDate() + dias);
  return iso(d);
};

/** Os dias (os dois contam) que cada filtro fixo cobre. */
export function janelaDeVendas(hoje: string, periodo: PeriodoDeVendas): { de: string; ate: string } {
  if (periodo === "ontem") return { de: somar(hoje, -1), ate: somar(hoje, -1) };
  if (periodo === "mes") return { de: `${hoje.slice(0, 8)}01`, ate: hoje };
  return { de: somar(hoje, periodo === "7dias" ? -6 : periodo === "30dias" ? -29 : 0), ate: hoje };
}

/** Todos os dias da janela, mesmo os sem venda: o gráfico não pode pular dia. */
export function diasEntre(de: string, ate: string): string[] {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somar(d, 1)) dias.push(d);
  return dias;
}
