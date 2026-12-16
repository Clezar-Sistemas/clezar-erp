import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import type { components } from "@comum/api/schema";

/**
 * Cliente e revendedor têm os mesmos dados (nome, documento, contato, endereço com mapa, observação, situação) e a
 * mesma tela. O que muda é o nome, os textos e o servidor que guarda. Cada cadastro entrega um `CadastroDePessoa`.
 */
// Os três contratos (cliente, revendedor, fornecedor) têm o mesmo formato; o do cliente serve de molde para o tipo comum.
export type PessoaCompleta = components["schemas"]["ClienteDto"];
export type PessoaResumo = components["schemas"]["ClienteResumoDto"];
export type PedidoDePessoa = components["schemas"]["ClienteRequest"];
export type ResultadoPessoa = ResultadoDoSalvar & { registro?: PessoaCompleta };

/** Os nomes e as frases do cadastro: o que muda de um cadastro de pessoa para outro na tela. */
export interface TextosDoCadastro {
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
}

/** Onde as telas do cadastro ficam na navegação. */
export interface RotasDoCadastro {
  /** A raiz das rotas da tela em que se está ("cadastros/clientes", "encomendas/clientes"...). */
  raiz(rota: string): string;
  /** A rota é de uma tela deste cadastro (lista, novo, consulta, edição, cópia)? */
  ehRota(rota: string): boolean;
}

/** O que só lê: quem apenas lista ou busca pessoas (um seletor, por exemplo) depende só disto. */
export interface LeituraDoCadastro {
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<PessoaResumo>>;
  obter(id: string): Promise<{ registro?: PessoaCompleta; status: number }>;
}

/** O que grava. */
export interface GravacaoDoCadastro {
  criar(pedido: PedidoDePessoa): Promise<ResultadoPessoa>;
  atualizar(id: string, pedido: PedidoDePessoa): Promise<ResultadoPessoa>;
  alterarSituacao(id: string, ativo: boolean): Promise<boolean>;
}

/** Tudo que a tela de um cadastro de pessoa precisa. Cada cadastro entrega um destes. */
export interface CadastroDePessoa extends TextosDoCadastro, RotasDoCadastro, LeituraDoCadastro, GravacaoDoCadastro {
  /** Mostra, no cadastro, quanto já se comprou da pessoa (só o fornecedor). */
  comCompras?: boolean;
  /** A lista oferece abrir vendas, encomendas e títulos já filtrados pela pessoa (só o cliente). */
  rastreavel?: boolean;
  /** Mostra, no cadastro, quanto a pessoa já comprou (cliente e revendedor). */
  comVendas?: boolean;
  /** Mostra o campo "Comissão padrão (%)" (só o revendedor). */
  comComissaoPadrao?: boolean;
  /** Mostra o campo da foto (só o cliente). */
  comFoto?: boolean;
}
