import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type RegistroDeAuditoria = components["schemas"]["RegistroDeAuditoriaDto"];

export interface FiltroDaAuditoria {
  entidade: string;
  entidadeId: string;
  acao: string;
  de: string;
  ate: string;
  pagina: number;
}

export const TAMANHO_DA_PAGINA = 25;

export async function listarAuditoria(filtro: FiltroDaAuditoria): Promise<{ itens: RegistroDeAuditoria[]; total: number } | null> {
  const { data } = await clienteApi().GET("/api/administracao/auditoria", {
    params: {
      query: {
        Entidade: filtro.entidade || undefined,
        EntidadeId: filtro.entidadeId.trim() || undefined,
        Acao: filtro.acao || undefined,
        De: filtro.de || undefined,
        Ate: filtro.ate || undefined,
        Pagina: filtro.pagina,
        Tamanho: TAMANHO_DA_PAGINA,
      },
    },
  });
  return data ? { itens: data.itens ?? [], total: Number(data.total ?? 0) } : null;
}

export async function listarEntidadesAuditadas(): Promise<string[]> {
  const { data } = await clienteApi().GET("/api/administracao/auditoria/entidades");
  return data ?? [];
}
