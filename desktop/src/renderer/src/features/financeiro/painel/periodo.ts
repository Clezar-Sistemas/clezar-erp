export type PeriodoDoPainel = "semana" | "mes" | "trimestre";

export const PERIODOS_DO_PAINEL: { id: PeriodoDoPainel; rotulo: string; dias: number }[] = [
  { id: "semana", rotulo: "Próximos 7 dias", dias: 7 },
  { id: "mes", rotulo: "Próximos 30 dias", dias: 30 },
  { id: "trimestre", rotulo: "Próximos 90 dias", dias: 90 },
];

const dois = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

/** O vencimento de `hoje` até daqui a `dias` (os dias de hoje e do último valem). O que já venceu fica de fora: aparece como "vencido". */
export function janelaDoPeriodo(hoje: string, dias: number): { de: string; ate: string } {
  const [a = 0, m = 1, d = 1] = hoje.split("-").map(Number);
  const fim = new Date(a, m - 1, d + dias - 1, 12);
  return { de: hoje, ate: iso(fim) };
}

/** Quanto sobra se tudo que está em aberto no período for recebido e pago. */
export const saldoPrevisto = (aReceber: number, aPagar: number) => Math.round((aReceber - aPagar) * 100) / 100;
