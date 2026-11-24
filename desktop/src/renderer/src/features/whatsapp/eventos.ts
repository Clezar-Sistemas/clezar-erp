import type { EventoDeWhatsapp } from "@comum/tipos";

/** Como ficou uma mensagem da fila (`dados` do evento `mensagem`). */
export interface ResultadoDeMensagem {
  id: string;
  status: string;
  destino: string;
  erro: string | null;
}

/** Lê o `dados` de um evento `mensagem`. Qualquer outra coisa (outro tipo, JSON quebrado, campos faltando) devolve null. */
export function resultadoDeMensagem(evento: EventoDeWhatsapp): ResultadoDeMensagem | null {
  if (evento.tipo !== "mensagem" || !evento.dados) return null;
  try {
    const v = JSON.parse(evento.dados) as Record<string, unknown>;
    if (typeof v["id"] !== "string" || typeof v["status"] !== "string" || typeof v["destino"] !== "string") return null;
    return { id: v["id"], status: v["status"], destino: v["destino"], erro: typeof v["erro"] === "string" ? v["erro"] : null };
  } catch {
    return null;
  }
}
