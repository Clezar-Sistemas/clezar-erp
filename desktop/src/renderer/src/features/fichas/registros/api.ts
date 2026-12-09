import { comSaldoLivre } from "@/shared/pdv/saldo";
import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor, paraConsulta } from "@/shared/grid/servidor";
import type { ParamsGrid } from "@/shared/grid/logica";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { ProdutoParaPdv } from "@/shared/pdv/tipos";
import type { components } from "@comum/api/schema";

export type StatusDaFicha = components["schemas"]["StatusDaFicha"];
export type FichaResumo = components["schemas"]["FichaResumoDto"];
export type Ficha = components["schemas"]["FichaDto"];
export type ItemDaFicha = components["schemas"]["ItemDeFichaDto"];
export type AcertoDaFicha = components["schemas"]["AcertoDeFichaDto"];
export type PedidoDeFicha = components["schemas"]["FichaRequest"];
export type PedidoDeAcerto = components["schemas"]["AcertoDeFichaRequest"];
export type ResultadoDoAcerto = components["schemas"]["ResultadoDoAcertoDto"];
export type TotaisDeFichas = components["schemas"]["TotaisDeFichasDto"];
export type LinhaDeRevendedor = components["schemas"]["LinhaDeRevendedorDto"];
export type MeioDePagamentoResumo = components["schemas"]["MeioDePagamentoResumoDto"];
export type ConfiguracaoDeVendas = components["schemas"]["ConfiguracaoDeVendasDto"];

/** O resultado de uma chamada que muda uma ficha: o que o servidor devolveu, ou o motivo da recusa. */
export type ResultadoDaFicha<T> = { ok: true; registro: T } | Extract<ResultadoDoSalvar, { ok: false }>;

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/** A recusa de uma regra (409, como "Sem saldo: ...") vem com o motivo no título: é ele que a pessoa precisa ler. Nos outros erros vale o tratamento padrão. */
function recusa(status: number, corpo: CorpoDeErro): Extract<ResultadoDoSalvar, { ok: false }> {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Extract<ResultadoDoSalvar, { ok: false }>;
}

const chaveDeIdempotencia = () => ({ "Idempotency-Key": crypto.randomUUID() });

export const carregarFichas = carregarDoServidor<FichaResumo>((query) => clienteApi().GET("/api/fichas", { params: { query } }));

export async function obterFicha(id: string): Promise<{ registro?: Ficha; status: number }> {
  const { data, response } = await clienteApi().GET("/api/fichas/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export async function registrarFicha(pedido: PedidoDeFicha): Promise<ResultadoDaFicha<Ficha>> {
  const { data, error, response } = await clienteApi().POST("/api/fichas", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function editarFicha(id: string, pedido: components["schemas"]["EdicaoDeFichaRequest"]): Promise<ResultadoDaFicha<Ficha>> {
  const { data, error, response } = await clienteApi().PUT("/api/fichas/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function acertarFicha(id: string, pedido: PedidoDeAcerto): Promise<ResultadoDaFicha<ResultadoDoAcerto>> {
  const { data, error, response } = await clienteApi().POST("/api/fichas/{id}/acertos", { params: { path: { id } }, body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function cancelarFicha(id: string, motivo: string): Promise<ResultadoDaFicha<Ficha>> {
  const { data, error, response } = await clienteApi().POST("/api/fichas/{id}/cancelar", { params: { path: { id } }, body: { motivo, data: null }, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Os totais do que a lista mostra, com a mesma busca e os mesmos filtros dela. Nulo se falhou. */
export async function carregarTotaisDeFichas(params: ParamsGrid, sinal?: AbortSignal): Promise<TotaisDeFichas | null> {
  const { pagina: _pagina, tamanho: _tamanho, ordenar: _ordenar, ...consulta } = paraConsulta(params);
  const { data } = await clienteApi().GET("/api/fichas/totais", { params: { query: consulta }, signal: sinal });
  return data ?? null;
}

export async function carregarEmAbertoPorRevendedor(): Promise<LinhaDeRevendedor[] | null> {
  const { data } = await clienteApi().GET("/api/fichas/em-aberto-por-revendedor");
  return data ?? null;
}

// Os seletores leem as listas direto da API: a ficha não importa de outras features (Pessoas, Vendas, Financeiro).
export interface OpcaoDeCadastro {
  id: string;
  nome: string;
  ativo: boolean;
}

export const carregarRevendedoresParaFicha = carregarDoServidor<OpcaoDeCadastro>((query) => clienteApi().GET("/api/revendedores", { params: { query } }));
/** A comissão que o revendedor já tem como padrão (nulo se não tiver ou se não foi possível ler): a ficha nova nasce com ela. */
export async function obterComissaoPadraoDoRevendedor(id: string): Promise<number | null> {
  const { data } = await clienteApi().GET("/api/revendedores/{id}", { params: { path: { id } } });
  const padrao = (data as { comissaoPadrao?: number | null } | undefined)?.comissaoPadrao;
  return padrao == null ? null : Number(padrao);
}

export const carregarMeiosParaFicha = carregarDoServidor<MeioDePagamentoResumo>((query) => clienteApi().GET("/api/meios-de-pagamento", { params: { query } }));

/** Os produtos com preços e saldo por tamanho (a busca do PDV). Lança se o servidor não responde. */
export async function buscarProdutosParaFicha(busca: string, sinal?: AbortSignal): Promise<ProdutoParaPdv[]> {
  const { data } = await clienteApi().GET("/api/vendas/produtos", { params: { query: { busca: busca.trim() || undefined } }, signal: sinal });
  if (!data) throw new Error("Não foi possível buscar os produtos.");
  return comSaldoLivre(data);
}

export async function obterConfiguracaoParaFicha(): Promise<ConfiguracaoDeVendas | null> {
  const { data } = await clienteApi().GET("/api/vendas/configuracao");
  return data ?? null;
}
