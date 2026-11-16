/**
 * O que toda tela de cadastro de apoio (marca, grade, banco, maquininha...) precisa saber de si: os textos e onde fica na
 * navegação. Vive em `app` porque a lista e o formulário genéricos (`ListaDeCadastro`, `FormularioDeCadastro`) são de `app`
 * e os módulos (Estoque, Financeiro...) não importam um do outro.
 */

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
