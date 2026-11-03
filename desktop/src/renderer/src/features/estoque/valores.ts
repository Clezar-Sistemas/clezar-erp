/** O formulário comum dos cadastros com nome (marca, coleção): o valor como texto, a validação e a conversão de volta em pedido. */
import { z } from "zod";
import type { PedidoDeRegistro, RegistroCompleto } from "./cadastro";

export const esquemaDeRegistro = z.object({
  nome: z.string().trim().min(2, "Informe o nome (mínimo 2 letras).").max(100, "Nome muito longo."),
});

export type ValoresDeRegistro = z.infer<typeof esquemaDeRegistro>;

export const VALORES_EM_BRANCO: ValoresDeRegistro = { nome: "" };

export function deRegistroParaValores(r: RegistroCompleto): ValoresDeRegistro {
  return { nome: r.nome };
}

/** `versao` é a do registro que foi carregado para editar; no cadastro novo, nula. */
export function paraPedido(v: ValoresDeRegistro, versao: number | string | null): PedidoDeRegistro {
  return { nome: v.nome.trim(), versao };
}
