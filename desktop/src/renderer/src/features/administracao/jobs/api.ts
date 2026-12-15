import { clienteApi } from "@/shared/lib/api";
import type { components } from "@comum/api/schema";

export type Job = components["schemas"]["JobDto"];
export type Execucao = components["schemas"]["ExecucaoDeJobDto"];

export async function listarJobs(): Promise<Job[] | null> {
  const { data } = await clienteApi().GET("/api/administracao/jobs");
  return data ?? null;
}

export async function listarExecucoes(): Promise<Execucao[] | null> {
  const { data } = await clienteApi().GET("/api/administracao/jobs/execucoes", { params: { query: {} } });
  return data ?? null;
}

export type ResultadoDaExecucao = { ok: true; execucao: Execucao } | { ok: false; erro: string };

export async function executarJob(chave: string): Promise<ResultadoDaExecucao> {
  const { data, response } = await clienteApi().POST("/api/administracao/jobs/{chave}/executar", { params: { path: { chave } } });
  if (data) return { ok: true, execucao: data };
  return { ok: false, erro: response.status === 409 ? "Este job já está em execução." : "Não foi possível executar o job." };
}
