import { z } from "zod";
import { MAXIMO_EM_CENTAVOS } from "@/shared/inputs/dinheiro";
import type { ContaRecorrenteCompleta, PedidoDeContaRecorrente } from "./api";

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export const esquemaDeContaRecorrente = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
    /** Em centavos inteiros (como o campo de valor guarda); o pedido vai em reais. */
    valor: z.number({ message: "Informe o valor." }).int().min(1, "Informe o valor.").max(MAXIMO_EM_CENTAVOS, "Valor muito alto."),
    diaDoVencimento: z.string().regex(/^([1-9]|[12]\d|3[01])$/, "O dia vai de 1 a 31."),
    fornecedorId: z.string(),
    categoriaFinanceiraId: z.string().min(1, "Escolha a categoria."),
    /** O mês (aaaa-mm) em que começa e, se acabar, em que acaba. */
    inicio: z.string().regex(MES, "Informe o mês em que começa."),
    fim: z.string().refine((v) => v === "" || MES.test(v), "Mês inválido."),
    observacao: z.string().trim().max(1000, "Observação muito longa."),
  })
  .superRefine((v, contexto) => {
    if (v.fim !== "" && MES.test(v.inicio) && v.fim < v.inicio) contexto.addIssue({ code: "custom", path: ["fim"], message: "O fim não pode ser antes do início." });
  });

export type ValoresDeContaRecorrente = z.infer<typeof esquemaDeContaRecorrente>;

export const VALORES_EM_BRANCO: ValoresDeContaRecorrente = { nome: "", valor: 0, diaDoVencimento: "", fornecedorId: "", categoriaFinanceiraId: "", inicio: "", fim: "", observacao: "" };

/** "2026-11-01" vira "2026-11" (o campo de mês); e de volta no pedido. */
const doMes = (data: string | null | undefined) => (data ? data.slice(0, 7) : "");
const paraData = (mes: string) => `${mes}-01`;

export function deContaRecorrenteParaValores(c: ContaRecorrenteCompleta): ValoresDeContaRecorrente {
  return {
    nome: c.nome,
    valor: Math.round(Number(c.valor) * 100),
    diaDoVencimento: String(c.diaDoVencimento),
    fornecedorId: c.fornecedorId ?? "",
    categoriaFinanceiraId: c.categoriaFinanceiraId,
    inicio: doMes(c.inicio),
    fim: doMes(c.fim),
    observacao: c.observacao ?? "",
  };
}

/** `versao` é a da conta que foi carregada para editar; no cadastro novo, nula. */
export function paraPedido(v: ValoresDeContaRecorrente, versao: number | string | null): PedidoDeContaRecorrente {
  return {
    nome: v.nome.trim(),
    valor: v.valor / 100,
    diaDoVencimento: Number(v.diaDoVencimento),
    fornecedorId: v.fornecedorId || null,
    categoriaFinanceiraId: v.categoriaFinanceiraId,
    inicio: paraData(v.inicio),
    fim: v.fim === "" ? null : paraData(v.fim),
    observacao: v.observacao.trim() === "" ? null : v.observacao.trim(),
    versao,
  };
}
