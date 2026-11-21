import type { RotasDoCadastro, TextosDoCadastro } from "@/app/cadastro";

/** O cadastro tem uma rota só, no módulo Financeiro. */
const RAIZ = "financeiro/contas-recorrentes";

export const CADASTRO_DE_CONTAS_RECORRENTES: TextosDoCadastro & RotasDoCadastro = {
  singular: "conta recorrente",
  plural: "Contas recorrentes",
  novo: "Nova conta recorrente",
  cadastrar: "Cadastrar conta recorrente",
  carregando: "Carregando conta recorrente",
  dados: "Dados da conta recorrente",
  avisoDesativado: "Conta recorrente desativada: não gera mais contas a pagar.",
  inativado: "Conta recorrente inativada.",
  reativado: "Conta recorrente reativada.",
  mensagemInativar: (nome) => `${nome} deixa de gerar contas a pagar. As já geradas continuam, e você pode reativar depois.`,
  raiz: RAIZ,
  ehRota: (rota) => rota === RAIZ || rota.startsWith(`${RAIZ}/`),
};
