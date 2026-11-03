import type { ResultadoDoSalvar } from "@/shared/form/FormularioPadrao";
import type { PaginaGrid, ParamsGrid } from "@/shared/grid/logica";
import type { components } from "@comum/api/schema";

/**
 * Marca e coleção têm os mesmos dados (só o nome e a situação) e a mesma tela. O que muda é o nome, os textos e o
 * servidor que guarda. Cada cadastro entrega um `CadastroComNome`.
 */
// Os contratos de marca e de coleção têm o mesmo formato; o da marca serve de molde para o tipo comum.
export type RegistroCompleto = components["schemas"]["MarcaDto"];
export type RegistroResumo = components["schemas"]["MarcaResumoDto"];
export type PedidoDeRegistro = components["schemas"]["MarcaRequest"];
export type ResultadoDoRegistro = ResultadoDoSalvar & { registro?: RegistroCompleto };

/** Os nomes e as frases do cadastro: o que muda de um cadastro com nome para outro na tela. */
export interface TextosDoCadastro {
  /** "marca" */
  singular: string;
  /** "Marcas": nome da lista e da chave das visualizações salvas. */
  plural: string;
  /** "Nova marca" */
  novo: string;
  /** "Cadastrar marca" */
  cadastrar: string;
  /** "Carregando marca" */
  carregando: string;
  /** "Dados da marca": título da seção do formulário. */
  dados: string;
  /** Aviso no cadastro de quem está desativado. */
  avisoDesativado: string;
  /** "Marca inativada." */
  inativado: string;
  /** "Marca reativada." */
  reativado: string;
  /** Pergunta ao inativar pela lista. */
  mensagemInativar(nome: string): string;
}

/** Onde as telas do cadastro ficam na navegação. */
export interface RotasDoCadastro {
  /** A raiz das rotas do cadastro ("estoque/marcas"). */
  raiz: string;
  /** A rota é de uma tela deste cadastro (lista, novo, consulta, edição, cópia)? */
  ehRota(rota: string): boolean;
}

/** O que só lê: quem apenas lista ou busca registros (um seletor, por exemplo) depende só disto. */
export interface LeituraDoCadastro {
  carregar(params: ParamsGrid, sinal: AbortSignal): Promise<PaginaGrid<RegistroResumo>>;
  obter(id: string): Promise<{ registro?: RegistroCompleto; status: number }>;
}

/** O que grava. */
export interface GravacaoDoCadastro {
  criar(pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro>;
  atualizar(id: string, pedido: PedidoDeRegistro): Promise<ResultadoDoRegistro>;
  alterarSituacao(id: string, ativo: boolean): Promise<boolean>;
}

/** Tudo que a tela de um cadastro com nome precisa. Cada cadastro entrega um destes. */
export interface CadastroComNome extends TextosDoCadastro, RotasDoCadastro, LeituraDoCadastro, GravacaoDoCadastro {}
