import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor, paraConsulta } from "@/shared/grid/servidor";
import type { ParamsGrid } from "@/shared/grid/logica";
import { paraResultadoDoSalvar } from "@/shared/form/erros-do-servidor";
import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { components } from "@comum/api/schema";

export type StatusDoTitulo = components["schemas"]["StatusDoTitulo"];
export type BandeiraDeCartao = components["schemas"]["BandeiraDeCartao"];
export type ContaAReceber = components["schemas"]["ContaReceberDto"];
export type ContaAPagar = components["schemas"]["ContaPagarDto"];
export type PedidoDeContaAReceber = components["schemas"]["ContaReceberRequest"];
export type PedidoDeContaAPagar = components["schemas"]["ContaPagarRequest"];
export type PedidoDeBaixa = components["schemas"]["BaixaRequest"];
export type Baixa = components["schemas"]["BaixaDto"];
export type TotaisDeTitulos = components["schemas"]["TotaisDeTitulosDto"];
export type PedidoDeSubstituicao = components["schemas"]["SubstituicaoRequest"];
export type Substituicao = components["schemas"]["SubstituicaoDto"];

/** Os dois lados do financeiro: o que se recebe e o que se paga. */
export type LadoDoTitulo = "receber" | "pagar";

/** O resultado de uma chamada que muda um título: o que o servidor devolveu, ou o motivo da recusa. */
export type ResultadoDoTitulo<T> = { ok: true; registro: T } | Extract<ResultadoDoSalvar, { ok: false }>;

type CorpoDeErro = { title?: string; errors?: Record<string, string[]>; traceId?: string } | undefined;

/**
 * A recusa de uma regra (409) vem com o motivo no título ("Saldo insuficiente..."): é ele que a pessoa precisa ler. Nos outros
 * erros vale o tratamento padrão dos formulários.
 */
function recusa(status: number, corpo: CorpoDeErro): Extract<ResultadoDoSalvar, { ok: false }> {
  if (status === 409 && corpo?.title && !corpo.errors) return { ok: false, erro: corpo.title };
  return paraResultadoDoSalvar(status, corpo) as Extract<ResultadoDoSalvar, { ok: false }>;
}

const chaveDeIdempotencia = () => ({ "Idempotency-Key": crypto.randomUUID() });

export const carregarContasAReceber = carregarDoServidor<ContaAReceber>((query) => clienteApi().GET("/api/financeiro/contas-a-receber", { params: { query } }));
export const carregarContasAPagar = carregarDoServidor<ContaAPagar>((query) => clienteApi().GET("/api/financeiro/contas-a-pagar", { params: { query } }));

/** Lança o título; se for parcelado, devolve um por parcela. */
export async function lancarContaAReceber(pedido: PedidoDeContaAReceber): Promise<ResultadoDoTitulo<ContaAReceber[]>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-a-receber", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

export async function lancarContaAPagar(pedido: PedidoDeContaAPagar): Promise<ResultadoDoTitulo<ContaAPagar[]>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-a-pagar", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** As baixas já feitas no título, da mais antiga para a mais nova. Nulo se não foi possível carregar. */
export async function carregarBaixas(lado: LadoDoTitulo, id: string): Promise<Baixa[] | null> {
  const caminho = { params: { path: { id } } };
  const { data } = lado === "receber" ? await clienteApi().GET("/api/financeiro/contas-a-receber/{id}/baixas", caminho) : await clienteApi().GET("/api/financeiro/contas-a-pagar/{id}/baixas", caminho);
  return data ?? null;
}

/** Recebe ou paga (total ou parcial) e lança no extrato da conta. Devolve o título com o saldo novo. */
export async function baixarTitulo(lado: LadoDoTitulo, id: string, pedido: PedidoDeBaixa): Promise<ResultadoDoTitulo<ContaAReceber | ContaAPagar>> {
  const opcoes = { params: { path: { id } }, body: pedido, headers: chaveDeIdempotencia() };
  const { data, error, response } = lado === "receber" ? await clienteApi().POST("/api/financeiro/contas-a-receber/{id}/baixas", opcoes) : await clienteApi().POST("/api/financeiro/contas-a-pagar/{id}/baixas", opcoes);
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Estorna uma baixa: o título volta a dever o valor e o extrato da conta ganha o lançamento contrário. */
export async function estornarBaixa(lado: LadoDoTitulo, id: string, baixaId: string, motivo: string): Promise<ResultadoDoTitulo<ContaAReceber | ContaAPagar>> {
  const opcoes = { params: { path: { id, baixaId } }, body: { motivo, data: null }, headers: chaveDeIdempotencia() };
  const { data, error, response } =
    lado === "receber" ? await clienteApi().POST("/api/financeiro/contas-a-receber/{id}/baixas/{baixaId}/estornar", opcoes) : await clienteApi().POST("/api/financeiro/contas-a-pagar/{id}/baixas/{baixaId}/estornar", opcoes);
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Os totais do que a lista mostra (aberto, vencido, a vencer, quitado), com a mesma busca e os mesmos filtros dela. Nulo se falhou. */
export async function carregarTotais(lado: LadoDoTitulo, params: ParamsGrid, sinal?: AbortSignal): Promise<TotaisDeTitulos | null> {
  const { pagina: _pagina, tamanho: _tamanho, ordenar: _ordenar, ...consulta } = paraConsulta(params);
  const opcoes = { params: { query: consulta }, signal: sinal };
  const { data } = lado === "receber" ? await clienteApi().GET("/api/financeiro/contas-a-receber/totais", opcoes) : await clienteApi().GET("/api/financeiro/contas-a-pagar/totais", opcoes);
  return data ?? null;
}

export async function cancelarTitulo(lado: LadoDoTitulo, id: string): Promise<ResultadoDoTitulo<ContaAReceber | ContaAPagar>> {
  const opcoes = { params: { path: { id } } };
  const { data, error, response } = lado === "receber" ? await clienteApi().POST("/api/financeiro/contas-a-receber/{id}/cancelar", opcoes) : await clienteApi().POST("/api/financeiro/contas-a-pagar/{id}/cancelar", opcoes);
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}

/** Quem pode estar num título: só o que os seletores precisam. */
export interface OpcaoDePessoa {
  id: string;
  nome: string;
  ativo: boolean;
}

// Os seletores do formulário de título leem as listas direto da API: o financeiro não importa de outras features (Pessoas, Compras).
export const carregarClientesParaTitulo = carregarDoServidor<OpcaoDePessoa>((query) => clienteApi().GET("/api/financeiro/clientes", { params: { query } }));
export const carregarRevendedoresParaTitulo = carregarDoServidor<OpcaoDePessoa>((query) => clienteApi().GET("/api/financeiro/revendedores", { params: { query } }));
export const carregarFornecedoresParaTitulo = carregarDoServidor<OpcaoDePessoa>((query) => clienteApi().GET("/api/financeiro/fornecedores", { params: { query } }));
export const carregarCondicoesParaTitulo = carregarDoServidor<OpcaoDePessoa>((query) => clienteApi().GET("/api/financeiro/condicoes-de-pagamento", { params: { query } }));

/** Troca títulos a receber por outros (ver a substituição financeira no ADR 0010). */
export async function substituirTitulos(pedido: PedidoDeSubstituicao): Promise<ResultadoDoTitulo<Substituicao>> {
  const { data, error, response } = await clienteApi().POST("/api/financeiro/contas-a-receber/substituicoes", { body: pedido, headers: chaveDeIdempotencia() });
  return data ? { ok: true, registro: data } : recusa(response.status, error as CorpoDeErro);
}
