import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type Empresa = components["schemas"]["EmpresaDto"];
export type PedidoDeEmpresa = { nome: string; versao: number | string | null; logoBase64: string | null; cor: string; whatsapp: string; instagram: string; endereco: string };
export type ResultadoDaEmpresa = ResultadoDoSalvar & { registro?: Empresa };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export const carregarEmpresas = carregarDoServidor<Empresa>((query) => clienteApi().GET("/api/administracao/empresas", { params: { query } }));

export async function obterEmpresa(id: string) {
  const { data, response } = await clienteApi().GET("/api/administracao/empresas/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function criarEmpresa(pedido: PedidoDeEmpresa): Promise<ResultadoDaEmpresa> {
  // A chave de idempotência evita empresa duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/administracao/empresas", { body: { nome: pedido.nome, logoBase64: pedido.logoBase64, cor: pedido.cor, whatsapp: pedido.whatsapp, instagram: pedido.instagram, endereco: pedido.endereco }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarEmpresa(id: string, pedido: PedidoDeEmpresa): Promise<ResultadoDaEmpresa> {
  const { data, error, response } = await clienteApi().PUT("/api/administracao/empresas/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDaEmpresa(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/administracao/empresas/{id}/reativar" : "/api/administracao/empresas/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

export const carregarMinhasEmpresas = carregarDoServidor<Empresa>((query) => clienteApi().GET("/api/administracao/minha-empresa", { params: { query } }));

export async function obterMinhaEmpresa(id: string) {
  const { data, response } = await clienteApi().GET("/api/administracao/minha-empresa/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function atualizarMinhaEmpresa(id: string, pedido: PedidoDeEmpresa): Promise<ResultadoDaEmpresa> {
  const { data, error, response } = await clienteApi().PUT("/api/administracao/minha-empresa/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}
