import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import type { ClienteCompleto, ClienteResumo, PedidoDeCliente } from "@/features/pessoas/clientes/api";

/**
 * Cliente e revendedor têm os mesmos dados (nome, documento, contato, endereço com mapa, observação, situação) e a
 * mesma tela. O que muda é o nome, os textos e o servidor que guarda. Cada cadastro entrega um `CadastroDePessoa`.
 */
export type PessoaCompleta = ClienteCompleto;
export type PessoaResumo = ClienteResumo;
export type PedidoDePessoa = PedidoDeCliente;
export type ResultadoPessoa = ResultadoDoSalvar & { registro?: PessoaCompleta };

export interface CadastroDePessoa {
  /** "cliente" */
  singular: string;
  /** "Clientes": nome da lista e da chave das visualizações salvas. */
  plural: string;
  /** "Novo cliente" */
  novo: string;
  /** "Cadastrar cliente" */
  cadastrar: string;
  /** "Carregando cliente" */
  carregando: string;
  /** Aviso no cadastro de quem está desativado. */
  avisoDesativado: string;
  /** Pergunta ao inativar pela lista. */
  mensagemInativar(nome: string): string;
  /** A raiz das rotas da tela em que se está ("cadastros/clientes", "encomendas/clientes"...). */
  raiz(rota: string): string;
  /** A rota é de uma tela deste cadastro (lista, novo, consulta, edição, cópia)? */
  ehRota(rota: string): boolean;
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<PessoaResumo>>;
  obter(id: string): Promise<{ registro?: PessoaCompleta; status: number }>;
  criar(pedido: PedidoDePessoa): Promise<ResultadoPessoa>;
  atualizar(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa>;
  alterarSituacao(id: string, ativo: boolean): Promise<boolean>;
}
