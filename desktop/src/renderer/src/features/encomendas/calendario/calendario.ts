import type { EncomendaResumo } from "@/features/encomendas/registros/api";

/** Como uma encomenda aparece no calendário: o ponto colorido do dia dela. */
export type SituacaoNoCalendario = "novo" | "producao" | "parcial" | "pronta" | "atrasada";

export const SITUACOES_DO_CALENDARIO: { id: SituacaoNoCalendario; rotulo: string }[] = [
  { id: "novo", rotulo: "Novo" },
  { id: "producao", rotulo: "Em produção" },
  { id: "parcial", rotulo: "Fabricado parcialmente" },
  { id: "pronta", rotulo: "Pronta" },
  { id: "atrasada", rotulo: "Atrasada" },
];

/** A situação que vira ponto no calendário; nulo para o que não está mais esperando entrega (entregue, cancelada). */
export function situacaoNoCalendario(e: Pick<EncomendaResumo, "status" | "prazo" | "pedidas" | "fabricadas">): SituacaoNoCalendario | null {
  if (e.status === "Entregue" || e.status === "Cancelada") return null;
  if (e.prazo === "Atrasada") return "atrasada";
  if (e.status === "Pronta") return "pronta";
  if (e.status === "EmProducao") return Number(e.fabricadas) > 0 && Number(e.fabricadas) < Number(e.pedidas) ? "parcial" : "producao";
  return "novo";
}

const dois = (n: number) => String(n).padStart(2, "0");

/** Data local como "AAAA-MM-DD". */
export function paraIso(d: Date): string {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** "AAAA-MM-DD" como data local, ao meio-dia (a conta de dias não escorrega com horário de verão). */
export function deIso(iso: string): Date {
  const [a = 0, m = 1, d = 1] = iso.split("-").map(Number);
  return new Date(a, m - 1, d, 12);
}

export function somarDias(iso: string, dias: number): string {
  const d = deIso(iso);
  d.setDate(d.getDate() + dias);
  return paraIso(d);
}

/** Onde a janela começa: o domingo da semana anterior à de `hoje` (uma semana para trás, as demais para a frente). */
export function inicioDaJanela(hoje: string): string {
  const d = deIso(hoje);
  return somarDias(hoje, -d.getDay() - 7);
}

export const SEMANAS_DA_JANELA = 5;

/** O que se desenha (e se carrega) a mais de cada lado da janela, para a rolagem já ter o que mostrar. */
export const SEMANAS_DE_FOLGA = 2;
export const DIAS_DE_FOLGA = 2;

export interface DiaDoCalendario {
  iso: string;
  dia: number;
  /** Primeiro dia de um mês (mostra a sigla do mês em cima do número). */
  inicioDeMes: boolean;
}

export function diasDaJanela(inicio: string, semanas = SEMANAS_DA_JANELA): DiaDoCalendario[] {
  return Array.from({ length: semanas * 7 }, (_, i) => {
    const iso = somarDias(inicio, i);
    const d = deIso(iso);
    return { iso, dia: d.getDate(), inicioDeMes: d.getDate() === 1 };
  });
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const siglaDoMes = (iso: string) => MESES[deIso(iso).getMonth()]!;

/** "15 de nov – 19 de dez de 2026" (o ano só no fim; se a janela vira o ano, os dois). */
export function faixaDaJanela(inicio: string, semanas = SEMANAS_DA_JANELA): string {
  const fim = somarDias(inicio, semanas * 7 - 1);
  const a = deIso(inicio);
  const b = deIso(fim);
  const ponta = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]}`;
  return a.getFullYear() === b.getFullYear() ? `${ponta(a)} – ${ponta(b)} de ${b.getFullYear()}` : `${ponta(a)} de ${a.getFullYear()} – ${ponta(b)} de ${b.getFullYear()}`;
}

export interface EncomendaNoDia {
  encomenda: EncomendaResumo;
  situacao: SituacaoNoCalendario;
}

/** As encomendas esperando entrega, agrupadas pelo dia da previsão. */
export function agruparPorDia(encomendas: EncomendaResumo[]): Map<string, EncomendaNoDia[]> {
  const dias = new Map<string, EncomendaNoDia[]>();
  for (const encomenda of encomendas) {
    const situacao = situacaoNoCalendario(encomenda);
    if (!situacao) continue;
    const dia = encomenda.previsaoDeEntrega.slice(0, 10);
    dias.set(dia, [...(dias.get(dia) ?? []), { encomenda, situacao }]);
  }
  return dias;
}

/** Os pontos de um dia: cada situação uma vez, na ordem de importância (atrasada primeiro). */
export function pontosDoDia(itens: EncomendaNoDia[]): SituacaoNoCalendario[] {
  const ordem: SituacaoNoCalendario[] = ["atrasada", "novo", "producao", "parcial", "pronta"];
  const presentes = new Set(itens.map((i) => i.situacao));
  return ordem.filter((s) => presentes.has(s));
}

/** O domingo da semana de `iso`. */
export function inicioDaSemana(iso: string): string {
  return somarDias(iso, -deIso(iso).getDay());
}

/** A hora cheia combinada para a entrega; nulo quando não se combinou. */
export function horaCheia(e: Pick<EncomendaResumo, "horaDeEntrega">): number | null {
  return e.horaDeEntrega ? Number(e.horaDeEntrega.slice(0, 2)) : null;
}

/** A última linha de hora da semana; o que for combinado depois dela vai para o pós-expediente. */
const ULTIMA_HORA = 18;
export const POS_EXPEDIENTE = "pos";

/** A linha da semana em que a encomenda aparece: a hora cheia, o pós-expediente ou, sem hora combinada, nulo. */
export function linhaDaSemana(e: Pick<EncomendaResumo, "horaDeEntrega">): number | typeof POS_EXPEDIENTE | null {
  const hora = horaCheia(e);
  return hora !== null && hora > ULTIMA_HORA ? POS_EXPEDIENTE : hora;
}

/** As horas da semana: o horário comercial (8h às 18h), começando antes se houver entrega mais cedo. */
export function horasDaSemana(itens: EncomendaNoDia[]): number[] {
  const marcadas = itens.map((i) => horaCheia(i.encomenda)).filter((h): h is number => h !== null);
  const primeira = Math.min(8, ...marcadas);
  return Array.from({ length: ULTIMA_HORA - primeira + 1 }, (_, i) => primeira + i);
}

/** Na ordem do relógio; o que não tem hora vai para o fim. */
export function porHorario(itens: EncomendaNoDia[]): EncomendaNoDia[] {
  return [...itens].sort((a, b) => (a.encomenda.horaDeEntrega ?? "99").localeCompare(b.encomenda.horaDeEntrega ?? "99"));
}
