import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "financeiro/categorias";

export const CADASTRO_DE_CATEGORIAS_FINANCEIRAS: TextosDoCadastro & RotasDoCadastro = {
  singular: "categoria",
  plural: "Categorias",
  novo: "Nova categoria",
  cadastrar: "Cadastrar categoria",
  carregando: "Carregando categoria",
  dados: "Dados da categoria",
  avisoDesativado: "Categoria desativada: não aparece nas buscas.",
  inativado: "Categoria inativada.",
  reativado: "Categoria reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
