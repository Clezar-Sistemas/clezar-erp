import { z } from "zod";
import { inteiroDoTexto } from "@/shared/lib/numeros";
import type { CondicaoDePagamentoCompleto, CondicaoDePagamentoResumo, PedidoDeCondicaoDePagamento } from "./api";

/** Os números são digitados como texto; o esquema confere que são inteiros dentro da faixa que o servidor aceita. */
const inteiro = (minimo: number, maximo: number, mensagem: string) =>
  z.string().refine((t) => {
    const n = inteiroDoTexto(t);
    return Number.isInteger(n) && n >= minimo && n <= maximo;
  }, mensagem);

export const esquemaDeCondicao = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
    numeroDeParcelas: inteiro(1, 60, "O número de parcelas vai de 1 a 60."),
    primeiroVencimentoEmDias: inteiro(0, 365, "O primeiro vencimento vai de 0 a 365 dias."),
    intervaloEmDias: z.string(),
  })
  .superRefine((v, contexto) => {
    if (inteiroDoTexto(v.numeroDeParcelas) > 1 && !(inteiroDoTexto(v.intervaloEmDias) >= 1 && inteiroDoTexto(v.intervaloEmDias) <= 365)) {
      contexto.addIssue({ code: "custom", path: ["intervaloEmDias"], message: "Informe os dias entre uma parcela e a seguinte (1 a 365)." });
    }
  });

export type ValoresDeCondicao = z.infer<typeof esquemaDeCondicao>;

export const VALORES_EM_BRANCO: ValoresDeCondicao = { nome: "", numeroDeParcelas: "1", primeiroVencimentoEmDias: "0", intervaloEmDias: "0" };

export function deCondicaoParaValores(f: CondicaoDePagamentoCompleto): ValoresDeCondicao {
  return {
    nome: f.nome,
    numeroDeParcelas: String(f.numeroDeParcelas),
    primeiroVencimentoEmDias: String(f.primeiroVencimentoEmDias),
    intervaloEmDias: String(f.intervaloEmDias),
  };
}

/** `versao` é a da condição que foi carregada para editar; no cadastro novo, nula. À vista não tem intervalo. */
export function paraPedido(v: ValoresDeCondicao, versao: number | string | null): PedidoDeCondicaoDePagamento {
  const parcelas = inteiroDoTexto(v.numeroDeParcelas);
  return {
    nome: v.nome.trim(),
    numeroDeParcelas: parcelas,
    primeiroVencimentoEmDias: inteiroDoTexto(v.primeiroVencimentoEmDias),
    intervaloEmDias: parcelas > 1 ? inteiroDoTexto(v.intervaloEmDias) : 0,
    versao,
  };
}

/** Os vencimentos em dias a partir da operação: 3 parcelas, primeira em 30 e intervalo 30 → [30, 60, 90]. */
export function diasDosVencimentos(parcelas: number, primeiro: number, intervalo: number): number[] {
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > 60 || !Number.isInteger(primeiro) || primeiro < 0) return [];
  const passo = parcelas > 1 && Number.isInteger(intervalo) && intervalo > 0 ? intervalo : 0;
  return Array.from({ length: parcelas }, (_, i) => primeiro + i * passo);
}

/** "À vista", "30/60/90 dias" ou "3x de 0 em 0 dias"... o resumo que aparece na lista. */
export function resumoDaCondicao(f: Pick<CondicaoDePagamentoResumo, "numeroDeParcelas" | "primeiroVencimentoEmDias" | "intervaloEmDias">): string {
  const dias = diasDosVencimentos(Number(f.numeroDeParcelas), Number(f.primeiroVencimentoEmDias), Number(f.intervaloEmDias));
  if (dias.length === 1) return dias[0] === 0 ? "À vista" : `Em ${dias[0]} dias`;
  return `${dias.join("/")} dias`;
}
