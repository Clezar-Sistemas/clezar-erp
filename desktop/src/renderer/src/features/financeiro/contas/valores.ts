import { z } from "zod";
import { MAXIMO_EM_CENTAVOS } from "@/shared/inputs/dinheiro";
import type { ContaBancariaCompleto, PedidoDeContaBancaria } from "./api";

export const TIPOS_DE_CONTA = [
  { valor: "ContaCorrente", rotulo: "Conta no banco" },
  { valor: "Caixa", rotulo: "Caixa (dinheiro em espécie)" },
];

export const esquemaDeConta = z
  .object({
    nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
    tipo: z.enum(["ContaCorrente", "Caixa"], { message: "Escolha o tipo da conta." }),
    bancoId: z.string(),
    agencia: z.string().trim().max(10, "Agência muito longa."),
    numero: z.string().trim().max(20, "Número muito longo."),
    /** Em centavos inteiros (como o campo de valor guarda); o pedido vai em reais. */
    saldoInicial: z.number({ message: "Informe o saldo." }).int().min(0, "Informe um valor de zero em diante.").max(MAXIMO_EM_CENTAVOS, "Valor muito alto."),
  })
  .superRefine((v, contexto) => {
    if (v.tipo === "ContaCorrente" && v.bancoId === "") contexto.addIssue({ code: "custom", path: ["bancoId"], message: "Escolha o banco." });
  });

export type ValoresDeConta = z.infer<typeof esquemaDeConta>;

export const VALORES_EM_BRANCO: ValoresDeConta = { nome: "", tipo: "ContaCorrente", bancoId: "", agencia: "", numero: "", saldoInicial: 0 };

export function deContaParaValores(c: ContaBancariaCompleto): ValoresDeConta {
  return {
    nome: c.nome,
    tipo: c.tipo,
    bancoId: c.bancoId ?? "",
    agencia: c.agencia ?? "",
    numero: c.numero ?? "",
    saldoInicial: Math.round(Number(c.saldoInicial) * 100),
  };
}

/** `versao` é a da conta que foi carregada para editar; no cadastro novo, nula. O caixa não leva banco, agência nem número. */
export function paraPedido(v: ValoresDeConta, versao: number | string | null): PedidoDeContaBancaria {
  const banco = v.tipo === "ContaCorrente";
  return {
    nome: v.nome.trim(),
    tipo: v.tipo,
    bancoId: banco ? v.bancoId : null,
    agencia: banco && v.agencia.trim() !== "" ? v.agencia.trim() : null,
    numero: banco && v.numero.trim() !== "" ? v.numero.trim() : null,
    saldoInicial: v.saldoInicial / 100,
    versao,
  };
}
