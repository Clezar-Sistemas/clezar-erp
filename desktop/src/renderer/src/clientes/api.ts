import { clienteApi } from "@/lib/api";
import { carregarDoServidor } from "@/grid/servidor";
import { paraResultadoDoSalvar } from "@/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/form/FormularioPadrao";
import { soDigitos } from "@/lib/documentos";
import type { components } from "@shared/api/schema";

export type ClienteResumo = components["schemas"]["ClienteResumoDto"];
export type ClienteCompleto = components["schemas"]["ClienteDto"];
export type PedidoDeCliente = components["schemas"]["ClienteRequest"];

export const carregarClientes = carregarDoServidor<ClienteResumo>((query) => clienteApi().GET("/api/clientes", { params: { query } }));

export async function obterCliente(id: string): Promise<{ cliente?: ClienteCompleto; status: number }> {
  const { data, response } = await clienteApi().GET("/api/clientes/{id}", { params: { path: { id } } });
  return { cliente: data, status: response.status };
}

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

export async function criarCliente(pedido: PedidoDeCliente): Promise<ResultadoDoSalvar & { cliente?: ClienteCompleto }> {
  // A chave de idempotência evita cliente duplicado se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/clientes", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, cliente: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function atualizarCliente(id: string, pedido: PedidoDeCliente): Promise<ResultadoDoSalvar & { cliente?: ClienteCompleto }> {
  const { data, error, response } = await clienteApi().PUT("/api/clientes/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, cliente: data } : paraResultadoDoSalvar(response.status, error as CorpoDeErro);
}

export async function alterarSituacao(id: string, ativo: boolean): Promise<boolean> {
  const caminho = ativo ? "/api/clientes/{id}/reativar" : "/api/clientes/{id}/desativar";
  const { response } = await clienteApi().POST(caminho, { params: { path: { id } } });
  return response.ok;
}

/** Valores do formulário (texto) → pedido da API: vazio vira null e documento, telefone e CEP vão só com dígitos. */
export function paraPedido(v: ValoresDoCliente, versao: number | string | null): PedidoDeCliente {
  const texto = (t: string) => (t.trim() === "" ? null : t.trim());
  const digitos = (t: string) => (soDigitos(t) === "" ? null : soDigitos(t));
  const numero = (t: string) => (t.trim() !== "" && Number.isFinite(Number(t)) ? Number(t) : null);
  return {
    nome: v.nome.trim(),
    tipoDePreco: v.ehRevendedora ? "Atacado" : v.tipoDePreco,
    ehRevendedora: v.ehRevendedora,
    documento: digitos(v.documento),
    telefone: digitos(v.telefone),
    email: texto(v.email),
    cep: digitos(v.cep),
    logradouro: texto(v.logradouro),
    numero: texto(v.numero),
    complemento: texto(v.complemento),
    bairro: texto(v.bairro),
    cidade: texto(v.cidade),
    uf: texto(v.uf),
    latitude: numero(v.latitude),
    longitude: numero(v.longitude),
    observacao: texto(v.observacao),
    versao,
  };
}

export interface ValoresDoCliente {
  nome: string;
  tipoDePreco: "Varejo" | "Atacado";
  ehRevendedora: boolean;
  documento: string;
  telefone: string;
  email: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  /** Posição no mapa, como texto ("" = sem localização); vai para a API como número. */
  latitude: string;
  longitude: string;
  observacao: string;
}
