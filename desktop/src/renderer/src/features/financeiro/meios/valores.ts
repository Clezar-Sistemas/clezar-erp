import { z } from "zod";
import { inteiroDoTexto } from "@/shared/lib/numeros";
import type { MeioCompleto, PedidoDeMeio, TipoDoMeio } from "./api";
import { celulasDasTaxas, percentualValido, preenchida, soUmaParcela, taxasDasCelulas, type Celulas } from "./taxas";

/** Os tipos de meio, na ordem do seletor. É a classificação da nota fiscal: a lista é fechada. */
export const TIPOS: { valor: TipoDoMeio; rotulo: string }[] = [
  { valor: "Dinheiro", rotulo: "Dinheiro" },
  { valor: "Pix", rotulo: "PIX" },
  { valor: "CartaoDeDebito", rotulo: "Cartão de débito" },
  { valor: "CartaoDeCredito", rotulo: "Cartão de crédito" },
  { valor: "Boleto", rotulo: "Boleto" },
  { valor: "Transferencia", rotulo: "Transferência" },
  { valor: "Outros", rotulo: "Outros" },
];

export const rotuloDoTipo = (tipo: TipoDoMeio) => TIPOS.find((t) => t.valor === tipo)?.rotulo ?? tipo;

export const QUEM_PAGA_A_TAXA = [
  { valor: "Empresa", rotulo: "A empresa assume" },
  { valor: "Cliente", rotulo: "O cliente paga" },
];

export const MODOS_DE_RECEBIMENTO = [
  { valor: "TudoJunto", rotulo: "Tudo de uma vez (antecipado)" },
  { valor: "ParcelaAParcela", rotulo: "Parcela a parcela (uma por mês)" },
];

/** O que cada tipo pode ter. As regras de verdade estão no servidor; isto só poupa o que não vale. */
export const podeSerParcelado = (tipo: TipoDoMeio) => tipo === "CartaoDeCredito" || tipo === "Boleto";
export const temTabelaDeTaxas = (tipo: TipoDoMeio) => tipo === "CartaoDeCredito" || tipo === "CartaoDeDebito";
export const ehCredito = (tipo: TipoDoMeio) => tipo === "CartaoDeCredito";
/** Tem taxa a pagar, e então vale perguntar quem arca com ela. */
export const temTaxaAPagar = (tipo: TipoDoMeio) => tipo === "Pix" || temTabelaDeTaxas(tipo);

/** Os parâmetros de partida de um meio novo do tipo (os mesmos do servidor). */
export function padraoDoTipo(tipo: TipoDoMeio): { aceitaParcelas: boolean; aguardaConciliacao: boolean; prazoEmDiasUteis: string } {
  if (tipo === "CartaoDeCredito" || tipo === "Boleto") return { aceitaParcelas: true, aguardaConciliacao: true, prazoEmDiasUteis: "1" };
  if (tipo === "CartaoDeDebito") return { aceitaParcelas: false, aguardaConciliacao: true, prazoEmDiasUteis: "1" };
  return { aceitaParcelas: false, aguardaConciliacao: false, prazoEmDiasUteis: "0" };
}

export const esquemaDeMeio = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
  tipo: z.enum(["Dinheiro", "Pix", "CartaoDeDebito", "CartaoDeCredito", "Boleto", "Transferencia", "Outros"], { message: "Escolha o tipo." }),
  aceitaParcelas: z.boolean(),
  quemPagaATaxa: z.enum(["Empresa", "Cliente"]),
  aguardaConciliacao: z.boolean(),
  /** Vazio é "sem conta escolhida". */
  contaBancariaId: z.string(),
  prazoEmDiasUteis: z.string().refine((t) => inteiroDoTexto(t) >= 0 && inteiroDoTexto(t) <= 365, "O prazo vai de 0 a 365 dias úteis."),
  modo: z.enum(["TudoJunto", "ParcelaAParcela"]),
  /** Vazio é "sem operadora": a venda parcelada vira um título só, como antes. */
  operadoraId: z.string(),
  /** As células da tabela de taxas (só cartão). */
  taxas: z.record(z.string(), z.string().optional()).superRefine((celulas, contexto) => {
    for (const [chave, texto] of Object.entries(celulas)) {
      if (preenchida(texto) && !percentualValido(texto)) contexto.addIssue({ code: "custom", path: [chave], message: "O percentual vai de 0 a 100." });
    }
  }),
});

export type ValoresDeMeio = z.infer<typeof esquemaDeMeio>;

export const VALORES_EM_BRANCO: ValoresDeMeio = {
  nome: "",
  tipo: "Dinheiro",
  ...padraoDoTipo("Dinheiro"),
  quemPagaATaxa: "Empresa",
  contaBancariaId: "",
  modo: "TudoJunto",
  operadoraId: "",
  taxas: {},
};

export function deMeioParaValores(m: MeioCompleto): ValoresDeMeio {
  return {
    nome: m.nome,
    tipo: m.tipo,
    aceitaParcelas: m.aceitaParcelas,
    quemPagaATaxa: m.quemPagaATaxa,
    aguardaConciliacao: m.aguardaConciliacao,
    contaBancariaId: m.contaBancariaId ?? "",
    prazoEmDiasUteis: String(m.prazoEmDiasUteis),
    modo: m.modo,
    operadoraId: m.operadoraId ?? "",
    taxas: celulasDasTaxas(m.taxas),
  };
}

/**
 * O que o formulário deve ficar quando o tipo muda. Num meio novo, vale o padrão do tipo (parcelas, conciliação, prazo). Em
 * qualquer meio, o que o tipo novo não pode ter sai: parcelas fora de crédito e boleto, tabela de taxas fora do cartão e, no
 * débito, só a linha de 1 parcela.
 */
export function ajustarAoTipo(valores: ValoresDeMeio, tipo: TipoDoMeio, meioNovo: boolean): ValoresDeMeio {
  const base = meioNovo ? { ...valores, ...padraoDoTipo(tipo) } : valores;
  return {
    ...base,
    tipo,
    aceitaParcelas: podeSerParcelado(tipo) && base.aceitaParcelas,
    taxas: !temTabelaDeTaxas(tipo) ? {} : tipo === "CartaoDeDebito" ? soUmaParcela(base.taxas) : base.taxas,
  };
}

/** `versao` é a do meio que foi carregado para editar; no cadastro novo, nula. Só entra no pedido o que o tipo pode ter. */
export function paraPedido(v: ValoresDeMeio, versao: number | string | null): PedidoDeMeio {
  return {
    nome: v.nome.trim(),
    tipo: v.tipo,
    aceitaParcelas: podeSerParcelado(v.tipo) && v.aceitaParcelas,
    quemPagaATaxa: v.quemPagaATaxa,
    aguardaConciliacao: v.aguardaConciliacao,
    contaBancariaId: v.contaBancariaId === "" ? null : v.contaBancariaId,
    prazoEmDiasUteis: inteiroDoTexto(v.prazoEmDiasUteis),
    modo: v.modo,
    operadoraId: temTabelaDeTaxas(v.tipo) && v.operadoraId !== "" ? v.operadoraId : null,
    taxas: temTabelaDeTaxas(v.tipo) ? taxasDasCelulas(v.taxas as Celulas, ehCredito(v.tipo)) : [],
    versao,
  };
}
