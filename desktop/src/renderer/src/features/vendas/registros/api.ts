import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor, paraConsulta } from "@/shared/grid/servidor";
import type { ParamsGrid } from "@/shared/grid/logica";
import { comSaldoLivre } from "@/shared/pdv/saldo";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type StatusDaVenda = components["schemas"]["StatusDaVenda"];
export type OrigemDaVenda = components["schemas"]["OrigemDaVenda"];
export type TipoDePreco = components["schemas"]["TipoDePreco"];
export type BandeiraDeCartao = NonNullable<components["schemas"]["BandeiraDeCartao"]>;
export type VendaResumo = components["schemas"]["VendaResumoDto"];
export type Venda = components["schemas"]["VendaDto"];
export type PedidoDeVenda = components["schemas"]["VendaRequest"];
export type ItemDoPedido = components["schemas"]["ItemDeVendaRequest"];
export type PagamentoDoPedido = components["schemas"]["PagamentoDaVendaRequest"];
export type TotaisDeVendas = components["schemas"]["TotaisDeVendasDto"];
export type ProdutoParaVenda = components["schemas"]["ProdutoParaVendaDto"];
export type VendasPorProduto = components["schemas"]["VendasPorProdutoDto"];
export type ResumoDeVendas = components["schemas"]["ResumoDeVendasDto"];
export type ConfiguracaoDeVendas = components["schemas"]["ConfiguracaoDeVendasDto"];
export type PedidoDeConfiguracao = components["schemas"]["ConfiguracaoDeVendasRequest"];
export type MeioDePagamentoResumo = components["schemas"]["MeioDePagamentoResumoDto"];

/** O resultado de uma chamada que muda uma venda: o que o servidor devolveu, ou o motivo da recusa. */
export type ResultadoDeVenda = { ok: true; registro: Venda } | Extract<ResultadoDoSalvar, { ok: false }>;

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/** A recusa de uma regra (409, como "Sem saldo: ...") vem com o motivo no título: é ele que a pessoa precisa ler. Nos outros erros vale o tratamento padrão. */
function recusa(status: number, corpo: CorpoDeErro): Extract<ResultadoDoSalvar, { ok: false }> {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Extract<ResultadoDoSalvar, { ok: false }>;
}

export const carregarVendas = carregarDoServidor<VendaResumo>((query) => clienteApi().GET("/api/vendas", { params: { query } }));

export async function obterVenda(id: string): Promise<{ registro?: Venda; status: number }> {
  const { data, response } = await clienteApi().GET("/api/vendas/{id}", { params: { path: { id } } });
  return { registro: data, status: response.status };
}

export type TituloDaVenda = components["schemas"]["ContaReceberDto"];

/** O rastreio: os títulos da venda e os que os substituíram. */
export async function carregarTitulosDaVenda(id: string): Promise<TituloDaVenda[] | null> {
  const { data } = await clienteApi().GET("/api/vendas/{id}/titulos", { params: { path: { id } } });
  return data ?? null;
}

export async function registrarVenda(pedido: PedidoDeVenda): Promise<ResultadoDeVenda> {
  // A chave de idempotência evita venda duplicada se a resposta se perder e a pessoa tentar de novo.
  const { data, error, response } = await clienteApi().POST("/api/vendas", { body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export type PedidoDeDevolucao = components["schemas"]["DevolucaoRequest"];

export async function devolverVenda(id: string, pedido: PedidoDeDevolucao): Promise<ResultadoDeVenda> {
  const { data, error, response } = await clienteApi().POST("/api/vendas/{id}/devolucoes", { params: { path: { id } }, body: pedido, headers: { "Idempotency-Key": crypto.randomUUID() } });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

// De onde sai o dinheiro devolvido: lê direto da API, sem importar do Financeiro.
export const carregarContasParaVenda = carregarDoServidor<components["schemas"]["ContaBancariaResumoDto"]>((query) => clienteApi().GET("/api/contas-bancarias", { params: { query } }));

export async function editarVenda(id: string, pedido: components["schemas"]["EdicaoDeVendaRequest"]): Promise<ResultadoDeVenda> {
  const { data, error, response } = await clienteApi().PUT("/api/vendas/{id}", { params: { path: { id } }, body: pedido });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export const carregarClientesParaEdicao = carregarDoServidor<{ id: string; nome: string; ativo: boolean }>((query) => clienteApi().GET("/api/clientes", { params: { query } }));

export async function cancelarVenda(id: string, motivo: string): Promise<ResultadoDeVenda> {
  const { data, error, response } = await clienteApi().POST("/api/vendas/{id}/cancelar", {
    params: { path: { id } },
    body: { motivo, data: null },
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Os totais do que a lista mostra (vendido e cancelado), com a mesma busca e os mesmos filtros dela. Nulo se falhou. */
export async function carregarTotaisDeVendas(params: ParamsGrid, sinal?: AbortSignal): Promise<TotaisDeVendas | null> {
  const { pagina: _pagina, tamanho: _tamanho, ordenar: _ordenar, ...consulta } = paraConsulta(params);
  const { data } = await clienteApi().GET("/api/vendas/totais", { params: { query: consulta }, signal: sinal });
  return data ?? null;
}

/** Produtos ativos com preços e saldo livre por tamanho (sem o separado em encomendas), para o PDV. Lança se o servidor não responde. */
export async function buscarProdutosParaVenda(busca: string, sinal?: AbortSignal): Promise<ProdutoParaVenda[]> {
  const { data } = await clienteApi().GET("/api/vendas/produtos", { params: { query: { busca: busca.trim() || undefined } }, signal: sinal });
  if (!data) throw new Error("Não foi possível buscar os produtos.");
  return comSaldoLivre(data);
}

export async function carregarVendasPorProduto(de: string, ate: string): Promise<{ ok: true; dados: VendasPorProduto } | { ok: false; erro: string }> {
  const { data, error } = await clienteApi().GET("/api/vendas/por-produto", { params: { query: { de, ate } } });
  if (data) return { ok: true, dados: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível carregar as vendas por produto." };
}

export async function carregarResumoDeVendas(de: string, ate: string): Promise<{ ok: true; dados: ResumoDeVendas } | { ok: false; erro: string }> {
  const { data, error } = await clienteApi().GET("/api/vendas/resumo", { params: { query: { de, ate } } });
  if (data) return { ok: true, dados: data };
  const corpo = error as CorpoDeErro;
  return { ok: false, erro: Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.title ?? "Não foi possível carregar o resumo de vendas." };
}

export async function obterConfiguracaoDeVendas(): Promise<ConfiguracaoDeVendas | null> {
  const { data } = await clienteApi().GET("/api/vendas/configuracao");
  return data ?? null;
}

export async function salvarConfiguracaoDeVendas(pedido: PedidoDeConfiguracao): Promise<{ ok: true; registro: ConfiguracaoDeVendas } | Extract<ResultadoDoSalvar, { ok: false }>> {
  const { data, error, response } = await clienteApi().PUT("/api/vendas/configuracao", { body: pedido });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

// O seletor de meios do PDV lê a lista direto da API: a venda não importa de outras features (Financeiro).
export const carregarMeiosParaVenda = carregarDoServidor<MeioDePagamentoResumo>((query) => clienteApi().GET("/api/meios-de-pagamento", { params: { query } }));
