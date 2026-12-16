import { clienteApi } from "@/shared/lib/api";
import { carregarDoServidor } from "@/shared/grid/servidor";
import type { components } from "@comum/api/schema";

export type BancoResumo = components["schemas"]["BancoResumoDto"];

export const carregarBancos = carregarDoServidor<BancoResumo>((query) => clienteApi().GET("/api/financeiro/bancos", { params: { query } }));

/** Quantos bancos o servidor entrega por página (o máximo dele). */
const TAMANHO_DA_PAGINA = 100;

/** A lista é a mesma para todas as empresas e só muda com uma nova versão do sistema: basta buscar uma vez por execução. */
let todos: Promise<BancoResumo[]> | null = null;

/** Todos os bancos, por código. Busca página a página na primeira vez e guarda o resultado. */
export function carregarTodosOsBancos(): Promise<BancoResumo[]> {
  todos ??= buscarTodos().catch((erro: unknown) => {
    // Falhou: a próxima tela tenta de novo em vez de ficar com a falha guardada.
    todos = null;
    throw erro;
  });
  return todos;
}

async function buscarTodos(): Promise<BancoResumo[]> {
  const bancos: BancoResumo[] = [];
  for (let pagina = 1; ; pagina++) {
    const resposta = await carregarBancos({ busca: "", filtros: {}, ordenar: [{ coluna: "codigo", direcao: "asc" }], pagina, tamanho: TAMANHO_DA_PAGINA });
    bancos.push(...resposta.itens);
    if (bancos.length >= resposta.total || resposta.itens.length === 0) return bancos;
  }
}
