import type { RotasDoCadastro, TextosDoCadastro } from "@/features/estoque/cadastro";

/** O cadastro tem uma rota só, no módulo Estoque. */
const RAIZ = "estoque/produtos";

export const CADASTRO_DE_PRODUTOS: TextosDoCadastro & RotasDoCadastro = {
  singular: "produto",
  plural: "Produtos",
  novo: "Novo produto",
  cadastrar: "Cadastrar produto",
  carregando: "Carregando produto",
  dados: "Dados do produto",
  avisoDesativado: "Produto desativado: não aparece nas buscas.",
  inativado: "Produto inativado.",
  reativado: "Produto reativado.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico fica como está, e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
