import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "financeiro/contas";

export const CADASTRO_DE_CONTAS_BANCARIAS: TextosDoCadastro & RotasDoCadastro = {
  singular: "conta",
  plural: "Contas",
  novo: "Nova conta",
  cadastrar: "Cadastrar conta",
  carregando: "Carregando conta",
  dados: "Dados da conta",
  avisoDesativado: "Conta desativada: não aparece nas buscas.",
  inativado: "Conta inativada.",
  reativado: "Conta reativada.",
  mensagemInativar: (nome) => `${nome} deixa de aparecer nas buscas. O histórico é mantido e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
