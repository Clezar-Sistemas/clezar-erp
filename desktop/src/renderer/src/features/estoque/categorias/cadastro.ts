import type { RotasDoCadastro, TextosDoCadastro } from "@/features/estoque/cadastro";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/categorias";

export const CADASTRO_DE_CATEGORIAS: TextosDoCadastro & RotasDoCadastro = {
  singular: "categoria",
  plural: "Categorias",
  novo: "Nova categoria",
  cadastrar: "Cadastrar categoria",
  carregando: "Carregando categoria",
  dados: "Dados da categoria",
  avisoDesativado: "Categoria desativada: não aparece nas buscas de produto.",
  inativado: "Categoria inativada.",
  reativado: "Categoria reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas de produto. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
