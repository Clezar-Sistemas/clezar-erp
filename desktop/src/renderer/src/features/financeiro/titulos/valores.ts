import { formatarCentavos } from "@/shared/inputs/dinheiro";
import type { StatusDoTitulo } from "./api";

/** O que cada título precisa para a tela: o que é igual nos dois lados (receber e pagar). */
export interface TituloNaTela {
  id: string;
  referencia: string;
  descricao: string;
  parcela: number | string;
  totalDeParcelas: number | string;
  vencimento: string;
  valor: number | string;
  valorBaixado: number | string;
  saldo: number | string;
  status: StatusDoTitulo;
  atrasado: boolean;
}

export const STATUS_DO_TITULO: { valor: StatusDoTitulo; rotulo: string }[] = [
  { valor: "Aberto", rotulo: "Aberto" },
  { valor: "Parcial", rotulo: "Parcial" },
  { valor: "Quitado", rotulo: "Quitado" },
  { valor: "Cancelado", rotulo: "Cancelado" },
  { valor: "Substituido", rotulo: "Substituído" },
];

export const rotuloDoStatus = (status: StatusDoTitulo) => STATUS_DO_TITULO.find((s) => s.valor === status)?.rotulo ?? status;

export const BANDEIRAS = [
  { valor: "Qualquer", rotulo: "Qualquer / não informada" },
  { valor: "Visa", rotulo: "Visa" },
  { valor: "Mastercard", rotulo: "Mastercard" },
  { valor: "Elo", rotulo: "Elo" },
  { valor: "Hipercard", rotulo: "Hipercard" },
  { valor: "Amex", rotulo: "American Express" },
  { valor: "Sorocred", rotulo: "Sorocred" },
  { valor: "Diners", rotulo: "Diners" },
  { valor: "Aura", rotulo: "Aura" },
  { valor: "Cabal", rotulo: "Cabal" },
  { valor: "Outras", rotulo: "Outras" },
] as const;

/** O valor do servidor (número ou texto, em reais) em centavos inteiros, sem passar por erro de ponto flutuante. */
export function centavosDoValor(valor: number | string | null | undefined): number {
  return Math.round(Number(valor ?? 0) * 100);
}

/** 1234.5 → "R$ 1.234,50"; -10 → "-R$ 10,00". */
export function reais(valor: number | string | null | undefined): string {
  const centavos = centavosDoValor(valor);
  return `${centavos < 0 ? "-" : ""}${formatarCentavos(Math.abs(centavos))}`;
}

/** "2026-11-16" de hoje, no relógio do computador (o campo de data do formulário usa este formato). */
export function hojeEmTexto(agora: Date = new Date()): string {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/** O que a pessoa vê na coluna "Parcela": "2/3", ou nada se o título não é parcelado. */
export function textoDaParcela(titulo: Pick<TituloNaTela, "parcela" | "totalDeParcelas">): string {
  return Number(titulo.totalDeParcelas) > 1 ? `${titulo.parcela}/${titulo.totalDeParcelas}` : "—";
}

/** Um título pode receber baixa se ainda tem saldo a baixar (aberto ou parcial). */
export const podeBaixar = (titulo: Pick<TituloNaTela, "status">) => titulo.status === "Aberto" || titulo.status === "Parcial";

/** Só o título aberto, que ainda não recebeu nenhuma baixa, pode ser cancelado. */
export const podeCancelar = (titulo: Pick<TituloNaTela, "status" | "valorBaixado">) => titulo.status === "Aberto" && centavosDoValor(titulo.valorBaixado) === 0;

export interface DinheiroDaBaixa {
  valor: number;
  juros: number;
  multa: number;
  desconto: number;
  /** A taxa retida pela operadora (só no recebimento). */
  taxa: number;
}

/**
 * O dinheiro que de fato entra ou sai da conta (tudo em centavos): o valor baixado, mais juros e multa, menos desconto e taxa.
 * É a mesma conta do servidor, mostrada antes de a pessoa confirmar.
 */
export function valorMovimentado({ valor, juros, multa, desconto, taxa }: DinheiroDaBaixa): number {
  return valor + juros + multa - desconto - taxa;
}

/** A taxa de uma baixa pelo percentual do título (a que o servidor copiou na criação), em centavos. */
export function taxaPeloPercentual(valorEmCentavos: number, percentual: number | string | null | undefined): number {
  return Math.round((valorEmCentavos * Number(percentual ?? 0)) / 100);
}

/** A rota de cada lista de títulos: é a "chave" que avisa as telas abertas de que os títulos mudaram. */
export const RAIZ_DO_TITULO = { receber: "financeiro/contas-a-receber", pagar: "financeiro/contas-a-pagar" } as const;

/** Soma meses a "aaaa-mm-dd" mantendo o dia (31 num mês de 30 dias vira o último dia do mês). */
export function somarMeses(data: string, meses: number): string {
  const [ano, mes, dia] = data.split("-").map(Number) as [number, number, number];
  const alvo = new Date(ano, mes - 1 + meses, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${alvo.getFullYear()}-${dois(alvo.getMonth() + 1)}-${dois(Math.min(dia, ultimo))}`;
}

/** Um título novo da substituição: valor em centavos e vencimento "aaaa-mm-dd". */
export interface NovoDaSubstituicao {
  valor: number;
  vencimento: string;
}

/** Divide o total em partes iguais (o resto de centavos vai na última), a primeira no vencimento dado e as outras mês a mês. */
export function dividirEmParcelas(totalEmCentavos: number, quantidade: number, primeiroVencimento: string): NovoDaSubstituicao[] {
  const partes = Math.max(1, Math.floor(quantidade));
  const base = Math.floor(totalEmCentavos / partes);
  return Array.from({ length: partes }, (_, i) => ({
    valor: i === partes - 1 ? totalEmCentavos - base * (partes - 1) : base,
    vencimento: somarMeses(primeiroVencimento, i),
  }));
}

/** Quem deve o título, para conferir que os escolhidos para substituir são todos da mesma pessoa. */
export const devedorDoTitulo = (t: { clienteId?: string | null; revendedorId?: string | null; operadoraId?: string | null }) => (t.operadoraId ? `o:${t.operadoraId}` : `${t.clienteId ?? ""}|${t.revendedorId ?? ""}`);
