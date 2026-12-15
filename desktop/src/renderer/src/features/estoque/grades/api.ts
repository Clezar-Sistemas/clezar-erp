import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type GradeCompleta = components["schemas"]["GradeDto"];
export type GradeResumo = components["schemas"]["GradeResumoDto"];
export type PedidoDeGrade = components["schemas"]["GradeRequest"];
export type ResultadoDaGrade = ResultadoDoSalvar & { registro?: GradeCompleta };

export const carregarGrades = carregarDoServidor<GradeResumo>((query) => clienteApi().GET("/api/estoque/grades", { params: { query } }));

export async function obterGrade(id: string) {
  const { data, response } = await clienteApi().GET("/api/estoque/grades/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarGrade(pedido: PedidoDeGrade): Promise<ResultadoDaGrade> {
  // A chave de idempotência evita grade duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/estoque/grades", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarGrade(id: string, pedido: PedidoDeGrade): Promise<ResultadoDaGrade> {
  const { data, error, response } = await clienteApi().PUT("/api/estoque/grades/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaGrade(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/estoque/grades/{id}/reativar" : "/api/estoque/grades/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}
