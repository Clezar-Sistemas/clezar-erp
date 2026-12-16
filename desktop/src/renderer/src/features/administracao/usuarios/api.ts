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

export const carregarUsuarios = carregarDoServidor<Usuario>((query) => clienteApi().GET("/api/administracao/usuarios", { params: { query } }));

export async function obterUsuario(id: string) {
  const { data, response } = await clienteApi().GET("/api/administracao/usuarios/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function criarUsuario(pedido: PedidoDeUsuario): Promise<ResultadoDoUsuario> {
  const { nome, login, senhaTemporaria, empresaIds } = pedido;
  const { data, error, response } = await clienteApi().POST("/api/administracao/usuarios", { body: { nome, login, senhaTemporaria, empresaIds }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarUsuario(id: string, pedido: PedidoDeUsuario): Promise<ResultadoDoUsuario> {
  const { nome, empresaIds, versao } = pedido;
  const { data, error, response } = await clienteApi().PUT("/api/administracao/usuarios/{id}", { params: { path: { id } }, body: { nome, empresaIds, versao } });
  return data ? { ok: true, registro: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

/** A senha nova é temporária: o usuário a troca ao entrar, e as sessões abertas caem. Devolve a mensagem de erro, se houver. */
export async function redefinirSenhaDoUsuario(id: string, senhaTemporaria: string): Promise<string | null> {
  const { error, response } = await clienteApi().POST("/api/administracao/usuarios/{id}/senha-temporaria", { params: { path: { id } }, body: { senhaTemporaria } });
  if (response.ok) return null;
  const erro = error as CorpoDeErro;
  return Object.values(erro?.errors ?? {})[0]?.[0] ?? erro?.title ?? "Não foi possível redefinir a senha.";
}

export async function alterarSituacaoDoUsuario(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/administracao/usuarios/{id}/reativar" : "/api/administracao/usuarios/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}
