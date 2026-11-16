import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type Usuario = components["schemas"]["UsuarioDto"];
export interface PedidoDeUsuario {
  nome: string;
  /** Só no cadastro novo: depois de criado, o login não muda. */
  login: string;
  /** Só no cadastro novo: o usuário troca na primeira entrada. */
  senhaTemporaria: string;
  empresaIds: string[];
  versao: number | string | null;
}
export type ResultadoDoUsuario = ResultadoDoSalvar & { registro?: Usuario };

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export const carregarUsuarios = carregarDoServidor<Usuario>((query) => clienteApi().GET("/api/admin/usuarios", { params: { query } }));

export async function obterUsuario(id: string) {
  const { data, response } = await clienteApi().GET("/api/admin/usuarios/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function criarUsuario(pedido: PedidoDeUsuario): Promise<ResultadoDoUsuario> {
  const { nome, login, senhaTemporaria, empresaIds } = pedido;
  const { data, error, response } = await clienteApi().POST("/api/admin/usuarios", { body: { nome, login, senhaTemporaria, empresaIds }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarUsuario(id: string, pedido: PedidoDeUsuario): Promise<ResultadoDoUsuario> {
  const { nome, empresaIds, versao } = pedido;
  const { data, error, response } = await clienteApi().PUT("/api/admin/usuarios/{id}", { params: { path: { id } }, body: { nome, empresaIds, versao } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacaoDoUsuario(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/admin/usuarios/{id}/reativar" : "/api/admin/usuarios/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}
