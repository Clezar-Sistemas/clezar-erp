/** "Nome" → "nome"; "EmpresaIds" → "empresaIds"; "Itens[0].Quantidade" → "itens.0.quantidade" (formato do react-hook-form). */
export function nomeDoCampo(chaveDoServidor: string): string {
  return chaveDoServidor
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean)
    .map((parte) => (/^\d+$/.test(parte) ? parte : parte.charAt(0).toLowerCase() + parte.slice(1)))
    .join(".");
}

/** Converte o ValidationProblemDetails do servidor (400) em { campo: mensagem }. */
export function errosPorCampo(corpo: { errors?: Record<string, string[]> } | undefined): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const [chave, mensagens] of Object.entries(corpo?.errors ?? {})) {
    if (mensagens[0]) resultado[nomeDoCampo(chave)] = mensagens[0];
  }
  return resultado;
}

import type { ResultadoDoSalvar } from "./FormularioPadrao";
import { classificarResposta } from "@/shared/lib/erros";

/**
 * Converte a resposta de erro de um salvar no que o formulário mostra: erros de campo (400 e 409 com `errors`)
 * ficam no campo certo; conflito de versão e demais erros viram a mensagem geral.
 */
export function paraResultadoDoSalvar(status: number, corpo: { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined): ResultadoDoSalvar {
  const campos = errosPorCampo(corpo);
  if (Object.keys(campos).length > 0) {
    return { ok: false, campos, erro: status === 409 ? undefined : "Corrija os campos indicados." };
  }
  if (status === 409) {
    return { ok: false, erro: "Outra pessoa alterou este cadastro enquanto você editava. Volte à lista, abra de novo e refaça a alteração." };
  }
  const erro = classificarResposta(status, corpo);
  return { ok: false, erro: erro.rastreio ? `${erro.detalhe} Código: ${erro.rastreio}` : (erro.detalhe ?? erro.titulo) };
}
