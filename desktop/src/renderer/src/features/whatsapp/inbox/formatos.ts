import { formatarTelefone } from "../NumeroDeWhatsappCard";
import type { Conversa } from "./api";

/** O nome que se sabe do contato: o do cliente, o do revendedor ou o que veio do WhatsApp. */
export function nomeConhecido(c: Conversa): string {
  return c.clienteNome ?? c.revendedorNome ?? c.nome ?? "";
}

/** Como a conversa se chama na tela: o nome conhecido ou o telefone. */
export function nomeDaConversa(c: Conversa): string {
  return nomeConhecido(c) || formatarTelefone(c.telefone);
}

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

export const formatarHora = (iso: string): string => hora.format(new Date(iso));

/** Hoje mostra a hora; antes disso, o dia. */
export function quando(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  return data.toDateString() === agora.toDateString() ? hora.format(data) : dia.format(data);
}

/** O separador dos dias no chat. */
export function formatarDia(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  if (data.toDateString() === agora.toDateString()) return "Hoje";
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  return data.toDateString() === ontem.toDateString() ? "Ontem" : dia.format(data);
}
