import { formatarTelefone } from "../NumeroDeWhatsappCard";
import type { Conversa } from "./api";

/** Como a conversa se chama na tela: o cliente, o nome no WhatsApp ou o telefone. */
export function nomeDaConversa(c: Conversa): string {
  return c.clienteNome ?? c.nome ?? formatarTelefone(c.telefone);
}

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

export const formatarHora = (iso: string): string => hora.format(new Date(iso));

/** Hoje mostra a hora; antes disso, o dia. */
export function quando(iso: string, agora = new Date()): string {
  const data = new Date(iso);
  return data.toDateString() === agora.toDateString() ? hora.format(data) : dia.format(data);
}

export const formatarDia = (iso: string): string => dia.format(new Date(iso));
