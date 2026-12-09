import type { components } from "@comum/api/schema";
import { clienteApi } from "@/shared/lib/api";
import type { TipoDeCarga } from "./tipos";

export type ResultadoDaCarga = components["schemas"]["ResultadoDaCargaDto"];

export async function enviarCarga(tipo: TipoDeCarga, nomeDoArquivo: string, dadosBase64: string, apenasValidar: boolean): Promise<{ ok: true; resultado: ResultadoDaCarga } | { ok: false; erro: string }> {
  const { data, error } = await clienteApi().POST("/api/carga-inicial", { body: { tipo, nomeDoArquivo, dadosBase64, apenasValidar } });
  if (data) return { ok: true, resultado: data };
  const corpo = error as { title?: string; errors?: Record<string, string[]> } | undefined;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível enviar a planilha." };
}
